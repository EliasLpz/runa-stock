import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { DocumentReference, Firestore } from "firebase-admin/firestore";
import type { WorkspaceActor } from "@/entities/member/server";
import { InventoryError } from "@/entities/inventory/server";
import { serverNow } from "@/shared/lib/server-clock";
import {
  canManagePaymentAccount,
  parsePaymentAccount,
  type DisconnectReason,
  type PaymentAccount,
  type CollectAt,
} from "../model/account";
import {
  PaymentProviderError,
  type PaymentProvider,
  type PaymentProviderId,
  type ProviderTokens,
} from "../model/provider";
import { currentTokenKey, decryptToken, encryptToken } from "./token-crypto.server";

/** Lo que dura un `state` de OAuth sin usarse. */
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
/** Se renueva el token si le queda menos de esto (D-18.5, perezosa: sin cron). */
const REFRESH_MARGIN_MS = 7 * 24 * 60 * 60 * 1000;

function root(db: Firestore, workspaceId: string) {
  return db.collection("workspaces").doc(workspaceId);
}

export function paymentRefs(db: Firestore, workspaceId: string, locationId: string) {
  return {
    account: root(db, workspaceId).collection("paymentAccounts").doc(locationId),
    status: root(db, workspaceId).collection("paymentStatus").doc(locationId),
    /** Fase 21: la terminal Point Smart ligada a esa cuenta. */
    terminal: root(db, workspaceId).collection("paymentTerminals").doc(locationId),
    secret: db.collection("paymentSecrets").doc(`${workspaceId}__${locationId}`),
  };
}

/**
 * Rol propio del actor en la ubicación (D-P3): el super admin no es admin en bodegas ajenas y el
 * dueño no cuenta como admin de un punto. Mismo criterio que `paymentAccounts` en las reglas.
 */
export function canActorManagePayments(actor: WorkspaceActor, locationId: string): boolean {
  const suspended = actor.suspendedLocations.includes(locationId);
  const role = actor.isOwner ? "admin" : suspended ? null : (actor.access[locationId] ?? null);
  return canManagePaymentAccount({ locationId, isOwner: actor.isOwner, role });
}

// ------------------------------------------------------------------------------ conectar

function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

/**
 * Paso 1 del OAuth: guarda `oauthStates/{nonce}` (cerrado a todo cliente) con el verificador PKCE
 * y a dónde regresar, y devuelve la URL de autorización del proveedor.
 */
export async function startConnect(
  db: Firestore,
  input: {
    provider: PaymentProvider;
    workspaceId: string;
    locationId: string;
    uid: string;
    returnTo: string;
    redirectUri: string;
  },
): Promise<{ url: string }> {
  if (!currentTokenKey()) {
    throw new InventoryError(
      503,
      "El servidor no tiene la llave para guardar la conexión (falta PAYMENTS_TOKEN_KEY)",
    );
  }
  const nonce = randomBytes(24).toString("base64url");
  const { verifier, challenge } = pkcePair();
  const now = serverNow();
  // La URL primero: si el proveedor no está configurado, no queda un estado huérfano.
  const url = input.provider.authorizeUrl({
    state: nonce,
    codeChallenge: challenge,
    redirectUri: input.redirectUri,
  });
  await db
    .collection("oauthStates")
    .doc(nonce)
    .set({
      provider: input.provider.id,
      workspaceId: input.workspaceId,
      locationId: input.locationId,
      uid: input.uid,
      codeVerifier: verifier,
      returnTo: input.returnTo,
      createdAt: now,
      expiresAt: now + OAUTH_STATE_TTL_MS,
      usedAt: null,
    });
  return { url };
}

export type ConnectState = {
  workspaceId: string;
  locationId: string;
  uid: string;
  codeVerifier: string;
  returnTo: string;
};

/**
 * Paso 2: valida el `state` (existe, es de este proveedor, no se usó y no venció) y lo gasta en una
 * transacción, para que el mismo regreso no conecte dos veces.
 */
export async function consumeConnectState(
  db: Firestore,
  input: { provider: PaymentProviderId; state: string },
): Promise<{ ok: true; state: ConnectState } | { ok: false; reason: string; returnTo?: string }> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(input.state)) return { ok: false, reason: "state" };
  const ref = db.collection("oauthStates").doc(input.state);
  return db.runTransaction(async (transaction) => {
    const data = (await transaction.get(ref)).data();
    if (!data || data.provider !== input.provider) return { ok: false, reason: "state" };
    const returnTo = typeof data.returnTo === "string" ? data.returnTo : undefined;
    if (data.usedAt) return { ok: false, reason: "used", returnTo };
    const now = serverNow();
    if (typeof data.expiresAt !== "number" || data.expiresAt < now) {
      return { ok: false, reason: "expired", returnTo };
    }
    transaction.update(ref, { usedAt: now });
    return {
      ok: true,
      state: {
        workspaceId: String(data.workspaceId),
        locationId: String(data.locationId),
        uid: String(data.uid),
        codeVerifier: String(data.codeVerifier),
        returnTo: returnTo ?? "",
      },
    };
  });
}

/** Guarda la conexión: tokens cifrados, la cuenta (sin secretos) y el "cobra en línea". */
export async function saveConnection(
  db: Firestore,
  input: {
    provider: PaymentProviderId;
    workspaceId: string;
    locationId: string;
    tokens: ProviderTokens;
    connectedBy: string;
    connectedByName: string | null;
  },
): Promise<void> {
  const key = currentTokenKey();
  if (!key) throw new InventoryError(503, "Falta PAYMENTS_TOKEN_KEY en el servidor");
  const refs = paymentRefs(db, input.workspaceId, input.locationId);
  const now = serverNow();
  const batch = db.batch();
  batch.set(refs.secret, {
    provider: input.provider,
    workspaceId: input.workspaceId,
    locationId: input.locationId,
    accessTokenEnc: encryptToken(input.tokens.accessToken, key),
    refreshTokenEnc: input.tokens.refreshToken
      ? encryptToken(input.tokens.refreshToken, key)
      : null,
    keyVersion: key.version,
    updatedAt: now,
  });
  batch.set(
    refs.account,
    {
      provider: input.provider,
      externalUserId: input.tokens.externalUserId,
      externalLabel: input.tokens.externalLabel?.slice(0, 120) ?? null,
      status: "active",
      liveMode: input.tokens.liveMode,
      tokenExpiresAt: input.tokens.expiresAt,
      connectedBy: input.connectedBy,
      connectedByName: input.connectedByName?.slice(0, 80) ?? null,
      connectedAt: now,
      updatedAt: now,
      disconnectedAt: null,
      disconnectReason: null,
      // Cuándo se cobra y OXXO (Fase 18.5) son de la ubicación: reconectar los conserva.
    },
    { merge: true },
  );
  batch.set(refs.status, { onlineEnabled: true, updatedAt: now }, { merge: true });
  await batch.commit();
}

// ------------------------------------------------------------------------------ desconectar

type Writer = {
  update(ref: DocumentReference, data: Record<string, unknown>): unknown;
  set(ref: DocumentReference, data: Record<string, unknown>, options: { merge: boolean }): unknown;
  delete(ref: DocumentReference): unknown;
};

/**
 * Las escrituras de desconectar, para meterlas en el lote o la transacción de quien llama (D-P14:
 * en la misma operación que quita al admin o archiva el punto). La cuenta se archiva, los secretos
 * se borran y la tienda deja de cobrar en línea.
 */
export function writeDisconnect(
  writer: Writer,
  db: Firestore,
  input: { workspaceId: string; locationId: string; reason: DisconnectReason; now: number },
): void {
  const refs = paymentRefs(db, input.workspaceId, input.locationId);
  writer.update(refs.account, {
    status: "disconnected",
    disconnectedAt: input.now,
    disconnectReason: input.reason,
    updatedAt: input.now,
  });
  writer.delete(refs.secret);
  // La terminal es de esa cuenta (D-21.2): otra cuenta tendría otras.
  writer.delete(refs.terminal);
  writer.set(refs.status, { onlineEnabled: false, updatedAt: input.now }, { merge: true });
}

export async function loadPaymentAccount(
  db: Firestore,
  workspaceId: string,
  locationId: string,
): Promise<PaymentAccount | null> {
  const snapshot = await paymentRefs(db, workspaceId, locationId).account.get();
  return parsePaymentAccount(locationId, snapshot.data());
}

export async function disconnectAccount(
  db: Firestore,
  input: { workspaceId: string; locationId: string; reason: DisconnectReason },
): Promise<{ disconnected: boolean }> {
  const account = await loadPaymentAccount(db, input.workspaceId, input.locationId);
  if (!account || account.status === "disconnected") return { disconnected: false };
  const batch = db.batch();
  writeDisconnect(batch, db, { ...input, now: serverNow() });
  await batch.commit();
  return { disconnected: true };
}

/**
 * D-P14: las ubicaciones cuya cuenta conectó `uid` y en las que, con su acceso nuevo, ya no es
 * admin. `nextAdminAt(loc)` dice si sigue siéndolo. Se lee antes de armar el lote.
 */
export async function accountsToCutFor(
  db: Firestore,
  workspaceId: string,
  uid: string,
  nextAdminAt: (locationId: string) => boolean,
): Promise<string[]> {
  const connected = await root(db, workspaceId)
    .collection("paymentAccounts")
    .where("connectedBy", "==", uid)
    .get();
  return connected.docs
    .filter((doc) => doc.data().status !== "disconnected" && !nextAdminAt(doc.id))
    .map((doc) => doc.id);
}

// ------------------------------------------------------------------------------ tokens

/**
 * Los tokens de la ubicación, renovados si están por vencer (D-18.5). Si la renovación falla, la
 * cuenta queda "Reconectar" y se lanza un error legible; los tokens rotados se guardan antes de
 * usarse.
 */
export async function loadFreshTokens(
  db: Firestore,
  provider: PaymentProvider,
  input: { workspaceId: string; locationId: string; allowDisconnected?: boolean },
): Promise<{ tokens: ProviderTokens; account: PaymentAccount }> {
  const refs = paymentRefs(db, input.workspaceId, input.locationId);
  const [accountSnapshot, secretSnapshot] = await Promise.all([
    refs.account.get(),
    refs.secret.get(),
  ]);
  const account = parsePaymentAccount(input.locationId, accountSnapshot.data());
  const secret = secretSnapshot.data();
  if (!account || account.provider !== provider.id || !secret) {
    throw new PaymentProviderError("Esta ubicación no tiene una cuenta conectada", 409);
  }
  if (account.status === "disconnected" && !input.allowDisconnected) {
    throw new PaymentProviderError("La cuenta de cobro está desconectada", 409);
  }
  const version = typeof secret.keyVersion === "number" ? secret.keyVersion : -1;
  const accessToken = decryptToken(String(secret.accessTokenEnc ?? ""), version);
  const refreshToken = secret.refreshTokenEnc
    ? decryptToken(String(secret.refreshTokenEnc), version)
    : null;
  if (!accessToken) {
    throw new PaymentProviderError(
      "No se pudo leer la conexión guardada: vuelve a conectar la cuenta",
      409,
    );
  }
  const tokens: ProviderTokens = {
    accessToken,
    refreshToken,
    expiresAt: account.tokenExpiresAt,
    externalUserId: account.externalUserId,
    externalLabel: account.externalLabel,
    liveMode: account.liveMode,
  };
  const now = serverNow();
  if (tokens.expiresAt === null || tokens.expiresAt - now > REFRESH_MARGIN_MS) {
    return { tokens, account };
  }
  try {
    const next = await provider.refresh(tokens);
    const key = currentTokenKey();
    if (!key) throw new PaymentProviderError("Falta PAYMENTS_TOKEN_KEY en el servidor", 503);
    const batch = db.batch();
    batch.update(refs.secret, {
      accessTokenEnc: encryptToken(next.accessToken, key),
      refreshTokenEnc: next.refreshToken ? encryptToken(next.refreshToken, key) : null,
      keyVersion: key.version,
      updatedAt: now,
    });
    batch.update(refs.account, {
      tokenExpiresAt: next.expiresAt,
      externalLabel: next.externalLabel ?? account.externalLabel,
      status: account.status === "disconnected" ? "disconnected" : "active",
      updatedAt: now,
    });
    await batch.commit();
    return { tokens: next, account: { ...account, tokenExpiresAt: next.expiresAt } };
  } catch (error) {
    if (error instanceof PaymentProviderError && error.status === 401) {
      await refs.account.update({ status: "needs_reconnect", updatedAt: now });
    }
    throw error;
  }
}

/**
 * "¿Cuándo se cobra?" y "Aceptar OXXO y efectivo" (Fase 18.5, D-P9): sólo con la cuenta
 * conectada. Los pedidos ya hechos siguen su camino; esto vale para los siguientes.
 */
export async function savePaymentSettings(
  db: Firestore,
  input: {
    workspaceId: string;
    locationId: string;
    collectAt: CollectAt;
    acceptDelayed: boolean;
    /** `undefined` = no se toca (llamadas viejas); `null` = el piso. */
    minOrderCents?: number | null;
    actorName: string | null;
  },
): Promise<{ collectAt: CollectAt; acceptDelayed: boolean; minOrderCents: number | null }> {
  const refs = paymentRefs(db, input.workspaceId, input.locationId);
  const account = parsePaymentAccount(input.locationId, (await refs.account.get()).data());
  if (!account || account.status === "disconnected") {
    throw new InventoryError(409, "Conecta primero la cuenta de cobro de esta ubicación");
  }
  const now = serverNow();
  await refs.account.update({
    collectAt: input.collectAt,
    acceptDelayed: input.acceptDelayed,
    ...(input.minOrderCents !== undefined ? { minOrderCents: input.minOrderCents } : {}),
    settingsUpdatedByName: input.actorName?.slice(0, 80) ?? null,
    updatedAt: now,
  });
  return {
    collectAt: input.collectAt,
    acceptDelayed: input.acceptDelayed,
    minOrderCents: input.minOrderCents !== undefined ? input.minOrderCents : account.minOrderCents,
  };
}
