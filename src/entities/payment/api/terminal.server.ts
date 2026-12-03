import "server-only";
import { randomBytes } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { InventoryError, num, text, type Data } from "@/entities/inventory/server";
import type { PointChargeStatus } from "@/entities/sale/model/schema";
import { serverNow } from "@/shared/lib/server-clock";
import {
  externalReference,
  intentDocId,
  MIN_ONLINE_CENTS,
  parseExternalReference,
} from "../model/intent";
import {
  PaymentProviderError,
  type NormalizedPayment,
  type PaymentProvider,
  type ProviderTerminal,
} from "../model/provider";
import {
  parsePaymentTerminal,
  POINT_CHARGE_TTL_MS,
  pointChargeStatusFor,
  TERMINAL_PDV_MODE,
  terminalLabel,
  type PaymentTerminal,
} from "../model/terminal";
import { loadFreshTokens, loadPaymentAccount, paymentRefs } from "./accounts.server";
import type { ChargeTarget } from "./checkout.server";

/**
 * Cobro en mostrador con terminal Point Smart (Fase 21). Usa la cuenta conectada de la ubicación
 * (Fase 18) y los mismos intentos: el webhook de siempre asienta el pago (D-21.5, D-21.6).
 */

type ResolveProvider = (id: string) => PaymentProvider | null;

type TerminalProvider = PaymentProvider &
  Required<
    Pick<
      PaymentProvider,
      "listTerminals" | "activateTerminal" | "createTerminalCharge" | "cancelTerminalCharge"
    >
  >;

function supportsTerminals(provider: PaymentProvider): provider is TerminalProvider {
  return Boolean(
    provider.listTerminals &&
    provider.activateTerminal &&
    provider.createTerminalCharge &&
    provider.cancelTerminalCharge,
  );
}

/** La cuenta conectada de la ubicación, su adaptador (con terminal) y sus tokens. */
async function connectedProvider(
  db: Firestore,
  input: { workspaceId: string; locationId: string; resolveProvider: ResolveProvider },
) {
  const account = await loadPaymentAccount(db, input.workspaceId, input.locationId);
  if (!account || account.status === "disconnected") {
    throw new InventoryError(409, "Esta ubicación no tiene una cuenta de Mercado Pago conectada");
  }
  const provider = input.resolveProvider(account.provider);
  if (!provider || !supportsTerminals(provider)) {
    throw new PaymentProviderError("La cuenta conectada no maneja terminales", 409);
  }
  const { tokens } = await loadFreshTokens(db, provider, input);
  return { provider, tokens, account };
}

export async function loadPaymentTerminal(
  db: Firestore,
  workspaceId: string,
  locationId: string,
): Promise<PaymentTerminal | null> {
  const snapshot = await paymentRefs(db, workspaceId, locationId).terminal.get();
  return parsePaymentTerminal(locationId, snapshot.data());
}

export type ListedTerminal = ProviderTerminal & { label: string };

/** "Buscar terminales" (D-21.3): las de la cuenta conectada y cuál está ligada aquí. */
export async function listAccountTerminals(
  db: Firestore,
  input: { workspaceId: string; locationId: string; resolveProvider: ResolveProvider },
): Promise<{ terminals: ListedTerminal[]; linked: PaymentTerminal | null }> {
  const { provider, tokens } = await connectedProvider(db, input);
  const [terminals, linked] = await Promise.all([
    provider.listTerminals(tokens),
    loadPaymentTerminal(db, input.workspaceId, input.locationId),
  ]);
  return {
    terminals: terminals.map((terminal) => ({ ...terminal, label: terminalLabel(terminal.id) })),
    linked,
  };
}

/**
 * "Usar esta" (D-21.3): la terminal tiene que ser de la cuenta conectada; si no está en modo punto
 * de venta, se pone. Queda una por ubicación.
 */
export async function linkTerminal(
  db: Firestore,
  input: {
    workspaceId: string;
    locationId: string;
    terminalId: string;
    resolveProvider: ResolveProvider;
    actorName: string | null;
  },
): Promise<{ terminal: PaymentTerminal; activated: boolean }> {
  const { provider, tokens } = await connectedProvider(db, input);
  const found = (await provider.listTerminals(tokens)).find(
    (terminal) => terminal.id === input.terminalId,
  );
  if (!found) {
    throw new InventoryError(404, "Esa terminal no está en la cuenta de Mercado Pago conectada");
  }
  const activated = found.operatingMode !== TERMINAL_PDV_MODE;
  if (activated) await provider.activateTerminal(tokens, found.id);
  const now = serverNow();
  const data = {
    provider: provider.id,
    terminalId: found.id,
    label: terminalLabel(found.id),
    operatingMode: TERMINAL_PDV_MODE,
    storeId: found.storeId,
    posId: found.posId,
    linkedAt: now,
    linkedByName: input.actorName?.slice(0, 80) ?? null,
  };
  await paymentRefs(db, input.workspaceId, input.locationId).terminal.set(data);
  return { terminal: { ...data, locationId: input.locationId }, activated };
}

/** "Quitar terminal": Runa la olvida; la terminal vuelve a modo normal desde ella misma. */
export async function unlinkTerminal(
  db: Firestore,
  input: { workspaceId: string; locationId: string },
): Promise<{ removed: boolean }> {
  const ref = paymentRefs(db, input.workspaceId, input.locationId).terminal;
  if (!(await ref.get()).exists) return { removed: false };
  await ref.delete();
  return { removed: true };
}

function isOpen(target: ChargeTarget): boolean {
  return target.kind === "sale"
    ? target.data.status === "completed"
    : target.data.status === "sent" || target.data.status === "approved";
}

const PENDING: ReadonlySet<string> = new Set(["waiting", "check_terminal"]);

function pendingCharge(data: Data, now: number): Data | null {
  const charge = data.pointCharge as Data | null | undefined;
  if (!charge || !PENDING.has(String(charge.status)) || num(charge.expiresAt) <= now) return null;
  return charge;
}

export type CreatedTerminalCharge = {
  intentId: string;
  orderId: string;
  amountCents: number;
  expiresAt: number;
  terminalLabel: string | null;
};

/**
 * "Cobrar con terminal" (D-21.4): manda el saldo (o un anticipo) a la terminal de la ubicación. El
 * intento y `pointCharge` se guardan **después** de que el proveedor contesta.
 */
export async function createTerminalCharge(
  db: Firestore,
  input: {
    workspaceId: string;
    target: ChargeTarget;
    amountCents: number | null;
    resolveProvider: ResolveProvider;
    description: string;
    actorName: string | null;
  },
): Promise<CreatedTerminalCharge> {
  const { target, workspaceId } = input;
  if (!isOpen(target)) {
    throw new InventoryError(
      409,
      target.kind === "sale"
        ? "La venta está cancelada"
        : "Sólo se cobra una cotización emitida o aprobada",
    );
  }
  const balance = target.balanceCents;
  if (balance <= 0) throw new InventoryError(409, "No hay saldo por cobrar");
  const amountCents = input.amountCents ?? balance;
  if (amountCents > balance) {
    throw new InventoryError(400, "No puedes cobrar más de lo que falta", {
      balanceCents: balance,
    });
  }
  if (amountCents < MIN_ONLINE_CENTS) {
    throw new InventoryError(400, "El cobro con terminal es de $10 o más");
  }
  const now = serverNow();
  if (pendingCharge(target.data, now)) {
    throw new InventoryError(
      409,
      "Ya hay un cobro esperando en la terminal: revísalo o cancélalo primero",
    );
  }
  const terminal = await loadPaymentTerminal(db, workspaceId, target.locationId);
  if (!terminal) throw new InventoryError(409, "Esta ubicación no tiene una terminal ligada");
  const { provider, tokens } = await connectedProvider(db, {
    workspaceId,
    locationId: target.locationId,
    resolveProvider: input.resolveProvider,
  });
  if (terminal.provider !== provider.id) {
    throw new InventoryError(409, "La terminal es de otra cuenta: vuelve a ligarla en Ajustes");
  }

  const intentId = randomBytes(12).toString("hex");
  const expiresAt = now + POINT_CHARGE_TTL_MS;
  const order = await provider.createTerminalCharge(tokens, {
    terminalId: terminal.terminalId,
    externalReference: externalReference(workspaceId, intentId),
    amountCents,
    description: input.description,
    idempotencyKey: intentId,
  });

  const batch = db.batch();
  batch.set(db.collection("paymentIntents").doc(intentDocId(workspaceId, intentId)), {
    workspaceId,
    provider: provider.id,
    locationId: target.locationId,
    target: { kind: target.kind, id: target.id },
    channel: "point",
    terminalId: terminal.terminalId,
    amountCents,
    currency: "MXN",
    // El webhook encuentra el intento por el id de la orden (`locateCheckout`).
    checkoutId: order.orderId,
    checkoutUrl: null,
    expiresAt,
    status: "open",
    payments: {},
    createdAt: now,
    createdByName: input.actorName,
    updatedAt: now,
  });
  batch.update(target.ref, {
    pointCharge: {
      intentId,
      provider: provider.id,
      orderId: order.orderId,
      terminalId: terminal.terminalId,
      terminalLabel: terminal.label,
      amountCents,
      status: "waiting",
      createdAt: now,
      createdByName: input.actorName,
      expiresAt,
      cancelRequestedAt: null,
      updatedAt: now,
    },
  });
  await batch.commit();
  return {
    intentId,
    orderId: order.orderId,
    amountCents,
    expiresAt,
    terminalLabel: terminal.label,
  };
}

/** El cobro de la terminal vigente del documento, con el adaptador y los tokens para consultarlo. */
async function currentCharge(
  db: Firestore,
  input: { workspaceId: string; target: ChargeTarget; resolveProvider: ResolveProvider },
) {
  const charge = input.target.data.pointCharge as Data | null | undefined;
  const orderId = text(charge?.orderId);
  if (!charge || !orderId) throw new InventoryError(409, "No hay cobro en la terminal");
  const provider = input.resolveProvider(String(charge.provider));
  if (!provider || !supportsTerminals(provider)) {
    throw new PaymentProviderError("El proveedor de ese cobro no está disponible", 409);
  }
  const { tokens } = await loadFreshTokens(db, provider, {
    workspaceId: input.workspaceId,
    locationId: input.target.locationId,
    allowDisconnected: true,
  });
  return { charge, orderId, provider, tokens };
}

/**
 * "Revisar" (D-21.5): consulta la orden ahora, por si el aviso del proveedor tarda. Quien llama la
 * aplica con `applyAndNotify` (que también pone al día `pointCharge`).
 */
export async function refreshTerminalCharge(
  db: Firestore,
  input: { workspaceId: string; target: ChargeTarget; resolveProvider: ResolveProvider },
): Promise<{ payment: NormalizedPayment; provider: PaymentProvider }> {
  const { orderId, provider, tokens } = await currentCharge(db, input);
  return { payment: await provider.getPayment(tokens, orderId), provider };
}

/**
 * "Cancelar" (D-21.5): cancela en el proveedor, también si ya llegó a la terminal (ahí la
 * cancelación termina sola y llega por el webhook). Si ya no se puede (se pagó en ese instante),
 * se consulta y quien llama la aplica igual: nunca se pierde un pago.
 */
export async function cancelTerminalCharge(
  db: Firestore,
  input: { workspaceId: string; target: ChargeTarget; resolveProvider: ResolveProvider },
): Promise<{ payment: NormalizedPayment; provider: PaymentProvider }> {
  const { charge, orderId, provider, tokens } = await currentCharge(db, input);
  const now = serverNow();
  if (!pendingCharge(input.target.data, now)) {
    throw new InventoryError(409, "Ese cobro ya terminó en la terminal");
  }
  try {
    await provider.cancelTerminalCharge(tokens, orderId);
    await input.target.ref.update({
      pointCharge: { ...charge, cancelRequestedAt: now, updatedAt: now },
    });
  } catch (error) {
    // 409 del proveedor: ya no se puede cancelar (se pagó o venció). Lo dice la consulta.
    if (!(error instanceof PaymentProviderError) || error.status >= 500) throw error;
  }
  return { payment: await provider.getPayment(tokens, orderId), provider };
}

const FINAL: ReadonlySet<string> = new Set(["approved", "rejected", "cancelled", "expired"]);

/**
 * Pone al día `pointCharge` con lo que dijo el proveedor (ya consultado, nunca el cuerpo del
 * webhook). "Pagado" sólo si `applyPayment` ya abonó ese pago: si el abono no cuadró (otra cuenta,
 * otro monto), la pantalla no dice que se cobró. Un aviso viejo no regresa un cobro terminado.
 */
export async function syncTerminalCharge(
  db: Firestore,
  input: { workspaceId: string; payment: NormalizedPayment },
): Promise<PointChargeStatus | null> {
  const { workspaceId, payment } = input;
  const reference = parseExternalReference(payment.externalReference);
  if (!reference || reference.workspaceId !== workspaceId) return null;
  const intentRef = db
    .collection("paymentIntents")
    .doc(intentDocId(workspaceId, reference.intentId));
  return db.runTransaction(async (transaction) => {
    const intent = (await transaction.get(intentRef)).data();
    if (!intent || intent.workspaceId !== workspaceId || intent.channel !== "point") return null;
    const target = intent.target as Data | undefined;
    const kind = text(target?.kind);
    const id = text(target?.id);
    if ((kind !== "sale" && kind !== "quotation") || !id) return null;
    const docRef = db
      .collection("workspaces")
      .doc(workspaceId)
      .collection(kind === "sale" ? "sales" : "quotations")
      .doc(id);
    const data = (await transaction.get(docRef)).data();
    const charge = data?.pointCharge as Data | null | undefined;
    if (!charge || charge.intentId !== reference.intentId) return null;
    const next = pointChargeStatusFor(payment);
    const credited = Boolean(
      ((intent.payments as Data | undefined)?.[payment.externalPaymentId] as Data | undefined)
        ?.credited,
    );
    if (next === "approved" && !credited) return null;
    const current = String(charge.status);
    if (current === next || (FINAL.has(current) && !FINAL.has(next))) return null;
    transaction.update(docRef, {
      pointCharge: { ...charge, status: next, updatedAt: serverNow() },
    });
    return next;
  });
}
