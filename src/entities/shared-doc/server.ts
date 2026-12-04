import "server-only";
import { randomBytes } from "node:crypto";
import type { DocumentData, Firestore } from "firebase-admin/firestore";
import { InventoryError } from "@/entities/inventory/server";
import {
  SHARE_LOG_MAX,
  type SharedDocKind,
  type ShareLogEntry,
  type ShareLogTarget,
} from "./model/schema";

/** Punto de entrada **sólo de servidor** de los enlaces públicos y el registro de envíos. */
export { SHARE_LOG_TARGETS, SHARED_DOC_KINDS } from "./model/schema";

const COLLECTIONS: Record<ShareLogTarget, string> = {
  sale: "sales",
  quotation: "quotations",
  ticket: "tickets",
};

const MISSING: Record<ShareLogTarget, string> = {
  sale: "La venta no existe",
  quotation: "La cotización no existe",
  ticket: "El ticket no existe",
};

function targetRef(db: Firestore, workspaceId: string, kind: ShareLogTarget, docId: string) {
  return db.collection("workspaces").doc(workspaceId).collection(COLLECTIONS[kind]).doc(docId);
}

function sharedRef(db: Firestore, token: string) {
  return db.collection("sharedDocs").doc(token);
}

/** Ubicación del documento, para que la ruta decida quién lo toca. */
export async function loadShareTargetLocation(
  db: Firestore,
  workspaceId: string,
  kind: ShareLogTarget,
  docId: string,
): Promise<string | null> {
  const data = (await targetRef(db, workspaceId, kind, docId).get()).data();
  return data ? String(data.locationId) : null;
}

/**
 * Devuelve el enlace vigente del documento o crea uno (D-20.2). Idempotente: dos llamadas seguidas
 * dan el mismo token. Una cotización en borrador no se comparte (D-20.3).
 */
export async function ensureShareToken(
  db: Firestore,
  input: { workspaceId: string; kind: SharedDocKind; docId: string },
): Promise<{ token: string; created: boolean }> {
  const ref = targetRef(db, input.workspaceId, input.kind, input.docId);
  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const data = snapshot.data();
    if (!snapshot.exists || !data) throw new InventoryError(404, MISSING[input.kind]);
    if (input.kind === "quotation" && data.status === "draft") {
      throw new InventoryError(409, "Emite la cotización antes de mandarla");
    }
    const current = typeof data.shareToken === "string" ? data.shareToken : null;
    if (current) {
      const shared = (await tx.get(sharedRef(db, current))).data();
      if (shared && !shared.revokedAt && shared.workspaceId === input.workspaceId) {
        return { token: current, created: false };
      }
    }
    const token = randomBytes(32).toString("base64url");
    tx.set(sharedRef(db, token), {
      workspaceId: input.workspaceId,
      kind: input.kind,
      docId: input.docId,
      locationId: String(data.locationId),
      createdAt: Date.now(),
      revokedAt: null,
    });
    tx.update(ref, { shareToken: token });
    return { token, created: true };
  });
}

/** Invalida el enlace vigente: el siguiente envío crea otro (D-20.2). */
export async function revokeShareToken(
  db: Firestore,
  input: { workspaceId: string; kind: SharedDocKind; docId: string; actorName: string | null },
): Promise<{ revoked: boolean }> {
  const ref = targetRef(db, input.workspaceId, input.kind, input.docId);
  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const data = snapshot.data();
    if (!snapshot.exists || !data) throw new InventoryError(404, MISSING[input.kind]);
    const token = typeof data.shareToken === "string" ? data.shareToken : null;
    if (!token) return { revoked: false };
    tx.set(
      sharedRef(db, token),
      { revokedAt: Date.now(), revokedByName: input.actorName?.slice(0, 80) ?? null },
      { merge: true },
    );
    tx.update(ref, { shareToken: null });
    return { revoked: true };
  });
}

/**
 * Anota "se abrió WhatsApp con este mensaje" (D-20.6): los últimos `SHARE_LOG_MAX`. No dice que se
 * entregó; eso sólo lo sabrá la API de Meta.
 */
export async function appendShareLog(
  db: Firestore,
  input: {
    workspaceId: string;
    kind: ShareLogTarget;
    docId: string;
    messageKind: string;
    actorName: string | null;
  },
): Promise<ShareLogEntry> {
  const ref = targetRef(db, input.workspaceId, input.kind, input.docId);
  return db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const data = snapshot.data();
    if (!snapshot.exists || !data) throw new InventoryError(404, MISSING[input.kind]);
    const entry: ShareLogEntry = {
      at: Date.now(),
      byName: input.actorName?.slice(0, 80) ?? null,
      messageKind: input.messageKind,
      channel: "link",
    };
    const previous = Array.isArray(data.shareLog) ? (data.shareLog as unknown[]) : [];
    tx.update(ref, { shareLog: [...previous, entry].slice(-SHARE_LOG_MAX) });
    return entry;
  });
}

export type LoadedSharedDoc = {
  workspaceId: string;
  kind: SharedDocKind;
  docId: string;
  locationId: string;
  workspace: DocumentData;
  data: DocumentData;
};

/**
 * Lo que necesita la página pública: `null` si el token no existe, está revocado, no es de esta
 * bodega, la bodega no está activa, el documento ya no existe o es una cotización en borrador.
 */
export async function loadSharedDoc(
  db: Firestore,
  token: string,
  ownerId: string,
): Promise<LoadedSharedDoc | null> {
  const shared = (await sharedRef(db, token).get()).data();
  if (!shared || shared.revokedAt || shared.workspaceId !== ownerId) return null;
  const kind = shared.kind === "sale" || shared.kind === "quotation" ? shared.kind : null;
  if (!kind || typeof shared.docId !== "string") return null;
  const [workspaceSnapshot, docSnapshot] = await Promise.all([
    db.collection("workspaces").doc(ownerId).get(),
    targetRef(db, ownerId, kind, shared.docId).get(),
  ]);
  const workspace = workspaceSnapshot.data();
  const data = docSnapshot.data();
  if (!workspace || workspace.status !== "active" || !data) return null;
  // El enlace del documento es el que trae el documento: uno viejo que ya no manda no abre.
  if (data.shareToken !== token) return null;
  if (kind === "quotation" && data.status === "draft") return null;
  return {
    workspaceId: ownerId,
    kind,
    docId: shared.docId,
    locationId: String(data.locationId),
    workspace,
    data,
  };
}
