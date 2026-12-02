import "server-only";
import { randomBytes } from "node:crypto";
import type { DocumentReference, Firestore } from "firebase-admin/firestore";
import { InventoryError, num, text, type Data } from "@/entities/inventory/server";
import { serverNow } from "@/shared/lib/server-clock";
import { externalReference, intentDocId, MIN_ONLINE_CENTS } from "../model/intent";

export { MIN_ONLINE_CENTS };
import { PaymentProviderError, type PaymentProvider } from "../model/provider";
import { loadFreshTokens, loadPaymentAccount } from "./accounts.server";

/** Lo que dura un enlace de cobro al confirmar (§6.3). */
export const CHECKOUT_TTL_MS = 48 * 60 * 60 * 1000;

export type CheckoutTarget = { kind: "sale" | "quotation"; id: string };

/** Lo que necesita la ruta para decidir quién cobra y armar las URLs. */
export type ChargeTarget = {
  kind: "sale" | "quotation";
  id: string;
  ref: DocumentReference;
  data: Data;
  locationId: string;
  folio: string;
  balanceCents: number;
  ticketId: string | null;
};

/**
 * La venta o cotización a cobrar. Una cotización aprobada se cobra sobre su venta (los abonos ya
 * se asientan ahí). `null` si no existe.
 */
export async function loadChargeTarget(
  db: Firestore,
  workspaceId: string,
  target: CheckoutTarget,
): Promise<ChargeTarget | null> {
  const root = db.collection("workspaces").doc(workspaceId);
  let kind = target.kind;
  let ref = root.collection(kind === "sale" ? "sales" : "quotations").doc(target.id);
  let data = (await ref.get()).data();
  if (!data) return null;
  let ticketId: string | null =
    kind === "sale" ? (data.origin === "ticket" ? text(data.originId) : null) : text(data.ticketId);
  if (kind === "quotation" && data.status === "approved" && text(data.saleId)) {
    const saleRef = root.collection("sales").doc(String(data.saleId));
    const sale = (await saleRef.get()).data();
    if (sale) {
      kind = "sale";
      ref = saleRef;
      data = sale;
    }
  } else if (kind === "sale" && data.origin === "quotation" && text(data.originId)) {
    const quotation = (await root.collection("quotations").doc(String(data.originId)).get()).data();
    ticketId = text(quotation?.ticketId);
  }
  return {
    kind,
    id: ref.id,
    ref,
    data,
    locationId: String(data.locationId),
    folio: String(data.folio ?? ""),
    balanceCents: Math.max(0, num(data.totalCents) - num(data.paidCents)),
    ticketId,
  };
}

function isOpen(target: ChargeTarget): boolean {
  return target.kind === "sale"
    ? target.data.status === "completed"
    : target.data.status === "sent" || target.data.status === "approved";
}

export type CreatedCheckout = {
  intentId: string;
  url: string;
  amountCents: number;
  expiresAt: number;
  reused: boolean;
};

/**
 * "Cobrar en línea" (D-P8): un intento por el saldo de una venta o cotización, o menos (D-P13:
 * editable hacia abajo, nunca arriba). Si ya hay un enlace vigente por ese mismo monto, se regresa
 * ése. El intento se guarda **después** de que el proveedor contesta: nada a medias.
 */
export async function createCheckout(
  db: Firestore,
  input: {
    workspaceId: string;
    target: ChargeTarget;
    amountCents: number | null;
    resolveProvider: (id: string) => PaymentProvider | null;
    notificationUrl: (provider: string, locationId: string) => string;
    backUrl: string;
    title: string;
    actorName: string | null;
  },
): Promise<CreatedCheckout> {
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
    throw new InventoryError(400, "El cobro en línea es de $10 o más: cobra lo demás en mostrador");
  }

  const now = serverNow();
  const existing = target.data.onlineCheckout as Data | null | undefined;
  if (
    existing &&
    num(existing.amountCents) === amountCents &&
    num(existing.expiresAt) > now + 60 * 60 * 1000
  ) {
    const intent = (
      await db
        .collection("paymentIntents")
        .doc(intentDocId(workspaceId, String(existing.intentId)))
        .get()
    ).data();
    if (intent?.status === "open") {
      return {
        intentId: String(existing.intentId),
        url: String(existing.url),
        amountCents,
        expiresAt: num(existing.expiresAt),
        reused: true,
      };
    }
  }

  const account = await loadPaymentAccount(db, workspaceId, target.locationId);
  if (!account || account.status === "disconnected") {
    throw new InventoryError(409, "Esta ubicación no tiene una cuenta de cobro conectada");
  }
  const provider = input.resolveProvider(account.provider);
  if (!provider)
    throw new PaymentProviderError("El proveedor de esta cuenta no está disponible", 409);
  const { tokens } = await loadFreshTokens(db, provider, {
    workspaceId,
    locationId: target.locationId,
  });

  const ticket = target.ticketId
    ? (
        await db
          .collection("workspaces")
          .doc(workspaceId)
          .collection("tickets")
          .doc(target.ticketId)
          .get()
      ).data()
    : undefined;
  // Hexadecimal: va en el `external_reference` de Mercado Pago (sólo letras, números, - y _).
  const intentId = randomBytes(12).toString("hex");
  const expiresAt = now + CHECKOUT_TTL_MS;
  const checkout = await provider.createCheckout(tokens, {
    externalReference: externalReference(workspaceId, intentId),
    amountCents,
    title: input.title,
    notificationUrl: input.notificationUrl(provider.id, target.locationId),
    backUrl: input.backUrl,
    expiresAt,
    payerEmail: text(ticket?.customerEmail),
    excludeDelayedMethods: true,
  });

  const batch = db.batch();
  batch.set(db.collection("paymentIntents").doc(intentDocId(workspaceId, intentId)), {
    workspaceId,
    provider: provider.id,
    locationId: target.locationId,
    target: { kind: target.kind, id: target.id },
    amountCents,
    currency: "MXN",
    checkoutId: checkout.checkoutId,
    checkoutUrl: checkout.url,
    expiresAt: checkout.expiresAt,
    status: "open",
    payments: {},
    createdAt: now,
    createdByName: input.actorName,
    updatedAt: now,
  });
  batch.update(target.ref, {
    onlineCheckout: {
      intentId,
      provider: provider.id,
      url: checkout.url,
      amountCents,
      expiresAt: checkout.expiresAt,
      createdAt: now,
    },
  });
  if (target.ticketId && ticket && ticket.status !== "cancelled") {
    const current = (ticket.payment as Data | undefined)?.status;
    if (current !== "paid" && current !== "partial") {
      batch.update(
        db.collection("workspaces").doc(workspaceId).collection("tickets").doc(target.ticketId),
        { payment: { status: "pending", intentId, method: "online", updatedAt: now } },
      );
    }
  }
  await batch.commit();
  return { intentId, url: checkout.url, amountCents, expiresAt: checkout.expiresAt, reused: false };
}

/**
 * Cancelar una venta o rechazar una cotización con un enlace abierto lo vence (§6.3): el intento
 * queda `expired` y el enlace desaparece. Si el cliente paga de todos modos, el webhook lo registra
 * con el aviso "pagado a algo cancelado".
 */
export async function expireCheckout(
  db: Firestore,
  workspaceId: string,
  target: CheckoutTarget,
): Promise<boolean> {
  const ref = db
    .collection("workspaces")
    .doc(workspaceId)
    .collection(target.kind === "sale" ? "sales" : "quotations")
    .doc(target.id);
  const checkout = (await ref.get()).data()?.onlineCheckout as Data | null | undefined;
  if (!checkout) return false;
  const intentRef = db
    .collection("paymentIntents")
    .doc(intentDocId(workspaceId, String(checkout.intentId)));
  const intent = (await intentRef.get()).data();
  const now = serverNow();
  const batch = db.batch();
  if (intent?.status === "open") batch.update(intentRef, { status: "expired", updatedAt: now });
  batch.update(ref, { onlineCheckout: null });
  await batch.commit();
  return true;
}

/**
 * De qué bodega y ubicación es un cobro, por el id que dio el proveedor (la orden de Mercado
 * Pago). Su webhook de aplicación no trae `w` ni `l`: se busca el intento que guardó ese id.
 */
export async function locateCheckout(
  db: Firestore,
  provider: string,
  checkoutId: string,
): Promise<{ workspaceId: string; locationId: string } | null> {
  const found = await db
    .collection("paymentIntents")
    .where("checkoutId", "==", checkoutId)
    .limit(5)
    .get();
  const intent = found.docs.map((doc) => doc.data()).find((data) => data.provider === provider);
  if (!intent) return null;
  const workspaceId = text(intent.workspaceId);
  const locationId = text(intent.locationId);
  return workspaceId && locationId ? { workspaceId, locationId } : null;
}
