import "server-only";
import { randomBytes } from "node:crypto";
import type { DocumentReference, Firestore } from "firebase-admin/firestore";
import { InventoryError, num, shortId, text, type Data } from "@/entities/inventory/server";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { createSale } from "@/entities/sale/server";
import {
  SHIPPING_LINE_LABEL,
  type SaleExtraLine,
  type SaleLineInput,
  type SalePayment,
} from "@/entities/sale/model/schema";
import {
  shippingFeeCents,
  type FulfillmentChoice,
  type TicketFulfillment,
} from "@/entities/storefront/model/fulfillment";
import { listingId, storefrontSchema, type Storefront } from "@/entities/storefront/model/schema";
import { MAX_TICKET_LINES, ticketCode, type TicketInput } from "@/entities/ticket/model/schema";
import { formatCents } from "@/shared/lib/format";
import { serverNow } from "@/shared/lib/server-clock";
import { nextIntentStatus, paymentAlert, paymentEffect, ticketPaymentStatus } from "../model/apply";
import {
  externalReference,
  intentDocId,
  intentPaymentSchema,
  MIN_ONLINE_CENTS,
  paymentEventId,
  type IntentPayment,
  type PaymentIntent,
} from "../model/intent";
import {
  ONLINE_STORE_SELLER,
  ORDER_DELAYED_TTL_MS,
  ORDER_TTL_MS,
  orderChargeCents,
  type OrderDraft,
} from "../model/order";
import {
  PAYMENT_PROVIDER_LABELS,
  type NormalizedPayment,
  type PaymentProvider,
  type PaymentProviderId,
} from "../model/provider";
import { isAccountUsable, orderMinimumCents } from "../model/account";
import { loadFreshTokens, loadPaymentAccount } from "./accounts.server";
import type { ApplyPaymentResult } from "./apply-payment.server";

/**
 * Pedido de la tienda por el servidor (Fase 18.4 y 18.5, §6.4). Lo que el cliente manda sólo dice
 * qué y cuántos: el precio sale de la vitrina (`publicListings`) y el envío de la entrega de la
 * tienda. Sin cobro al pedir se levanta el ticket como siempre (con su entrega); con cobro al pedir
 * se guarda el pedido en el intento y **nada se crea** hasta que el proveedor aprueba el pago.
 */

export type OrderRequest = {
  workspaceId: string;
  locationId: string;
  customer: TicketInput;
  lines: Array<{
    productId: string;
    condition: OrderDraft["lines"][number]["condition"];
    qty: number;
  }>;
  fulfillment: FulfillmentChoice;
};

export type PreparedOrder = {
  storefront: Storefront;
  workspace: Data;
  lines: Array<{
    productId: string;
    name: string;
    qty: number;
    priceCents: number | null;
    condition: OrderDraft["lines"][number]["condition"];
  }>;
  subtotalCents: number;
  fulfillment: TicketFulfillment;
  totalCents: number;
};

/**
 * Valida el pedido contra la tienda abierta y su vitrina. `deliveryAllowed`: la bandera de cobro
 * en línea de la bodega (los envíos van con ella mientras dura el piloto, D-18.9).
 */
export async function prepareOrder(
  db: Firestore,
  request: OrderRequest,
  options: { deliveryAllowed: boolean },
): Promise<PreparedOrder> {
  const { workspaceId, locationId } = request;
  const workspace = (await db.collection("workspaces").doc(workspaceId).get()).data();
  if (!workspace || workspace.status !== "active") {
    throw new InventoryError(404, "Esta tienda no está disponible");
  }
  const storefrontDocId = `${workspaceId}__${locationId}`;
  const storefrontData = (await db.collection("storefronts").doc(storefrontDocId).get()).data();
  const parsed = storefrontData
    ? storefrontSchema.safeParse({ ...storefrontData, id: storefrontDocId })
    : null;
  const storefront = parsed?.success ? parsed.data : null;
  if (!storefront || storefront.workspaceId !== workspaceId || !storefront.isOpen) {
    throw new InventoryError(409, "La tienda está cerrada");
  }
  if (locationId !== MAIN_LOCATION_ID) {
    const branch = (
      await db
        .collection("workspaces")
        .doc(workspaceId)
        .collection("branches")
        .doc(locationId)
        .get()
    ).data();
    if (!branch || branch.status !== "active")
      throw new InventoryError(409, "La tienda está cerrada");
  }
  if (request.lines.length === 0) throw new InventoryError(400, "Tu carrito está vacío");
  if (request.lines.length > MAX_TICKET_LINES) {
    throw new InventoryError(400, `Máximo ${MAX_TICKET_LINES} artículos por pedido`);
  }
  const keys = new Set(request.lines.map((line) => `${line.productId}__${line.condition}`));
  if (keys.size !== request.lines.length) {
    throw new InventoryError(400, "Un artículo aparece dos veces en el carrito");
  }

  const listings = await Promise.all(
    request.lines.map((line) =>
      db
        .collection("publicListings")
        .doc(listingId(workspaceId, locationId, line.productId, line.condition))
        .get(),
    ),
  );
  const lines = request.lines.map((line, index) => {
    const listing = listings[index]?.data();
    const name = text(listing?.name) ?? "Un artículo";
    if (!listing || listing.published !== true || num(listing.qty) < 1) {
      throw new InventoryError(409, `“${name}” ya no está disponible. Quítalo del carrito.`);
    }
    if (line.qty > num(listing.qty)) {
      throw new InventoryError(
        409,
        `De “${name}” sólo quedan ${num(listing.qty)}. Ajusta la cantidad.`,
      );
    }
    return {
      productId: line.productId,
      name,
      qty: line.qty,
      priceCents: typeof listing.priceCents === "number" ? listing.priceCents : null,
      condition: line.condition,
    };
  });
  const subtotalCents = lines.reduce((sum, line) => sum + line.qty * (line.priceCents ?? 0), 0);

  const setup = storefront.fulfillment;
  const deliveryOn = options.deliveryAllowed && setup.delivery.enabled;
  let fulfillment: TicketFulfillment;
  if (request.fulfillment.method === "delivery") {
    if (!deliveryOn) throw new InventoryError(400, "Esta tienda no hace envíos");
    fulfillment = {
      method: "delivery",
      address: request.fulfillment.address,
      feeCents: shippingFeeCents(setup.delivery, subtotalCents),
      costMode: setup.delivery.costMode,
    };
  } else {
    if (deliveryOn && !setup.pickup.enabled) {
      throw new InventoryError(400, "Esta tienda sólo entrega a domicilio");
    }
    fulfillment = { method: "pickup", address: null, feeCents: null, costMode: null };
  }
  return {
    storefront,
    workspace,
    lines,
    subtotalCents,
    fulfillment,
    totalCents: orderChargeCents(subtotalCents, fulfillment.feeCents),
  };
}

function ticketsOf(db: Firestore, workspaceId: string) {
  return db.collection("workspaces").doc(workspaceId).collection("tickets");
}

/** El documento del ticket de un pedido (el mismo para los dos caminos). */
function ticketDoc(input: {
  storefrontId: string;
  locationId: string;
  customer: Pick<
    OrderDraft,
    "customerName" | "customerPhone" | "customerEmail" | "note" | "whatsappOptIn"
  >;
  lines: PreparedOrder["lines"];
  fulfillment: TicketFulfillment;
  totalCents: number;
  now: number;
}): Data {
  return {
    storefrontId: input.storefrontId,
    locationId: input.locationId,
    status: "new",
    customerName: input.customer.customerName,
    customerPhone: input.customer.customerPhone,
    ...(input.customer.customerEmail ? { customerEmail: input.customer.customerEmail } : {}),
    ...(input.customer.whatsappOptIn ? { whatsappOptIn: true } : {}),
    note: input.customer.note,
    lines: input.lines,
    totalCents: input.totalCents,
    // Recoger es lo de siempre: sólo el envío se guarda (así el tablero no cambia para nadie).
    fulfillment: input.fulfillment.method === "delivery" ? input.fulfillment : null,
    createdAt: input.now,
  };
}

/** Pedido sin cobro al pedir: el ticket de siempre, ahora con su entrega (18.4). */
export async function createOrderTicket(
  db: Firestore,
  input: { request: OrderRequest; prepared: PreparedOrder },
): Promise<{ ticketId: string }> {
  const ref = ticketsOf(db, input.request.workspaceId).doc();
  await ref.set(
    ticketDoc({
      storefrontId: input.prepared.storefront.id,
      locationId: input.request.locationId,
      customer: input.request.customer,
      lines: input.prepared.lines,
      fulfillment: input.prepared.fulfillment,
      totalCents: input.prepared.totalCents,
      now: serverNow(),
    }),
  );
  return { ticketId: ref.id };
}

/** ¿Esta ubicación cobra al pedir? Cuenta usable y su ajuste "al pedir". */
export async function collectsOnOrder(
  db: Firestore,
  workspaceId: string,
  locationId: string,
  resolveProvider: (id: string) => PaymentProvider | null,
): Promise<{ provider: PaymentProvider; acceptDelayed: boolean; minCents: number } | null> {
  const account = await loadPaymentAccount(db, workspaceId, locationId);
  if (!account || !isAccountUsable(account) || account.collectAt !== "on_order") return null;
  const provider = resolveProvider(account.provider);
  return provider
    ? { provider, acceptDelayed: account.acceptDelayed, minCents: orderMinimumCents(account) }
    : null;
}

/**
 * Cobro al pedir (18.5): el intento con el pedido adentro y el enlace del proveedor. El id del
 * ticket se aparta desde ahora para que el regreso del pago caiga en su seguimiento. Se guarda
 * **después** de que el proveedor contesta: nada a medias.
 */
export async function createOrderCheckout(
  db: Firestore,
  input: {
    request: OrderRequest;
    prepared: PreparedOrder;
    provider: PaymentProvider;
    acceptDelayed: boolean;
    /** Pedido mínimo de la ubicación (productos, sin envío); nunca menos de `MIN_ONLINE_CENTS`. */
    minCents?: number;
    notificationUrl: (provider: string, locationId: string) => string;
    backUrl: (ticketId: string) => Promise<string>;
  },
): Promise<{ ticketId: string; url: string; amountCents: number; expiresAt: number }> {
  const { request, prepared, provider } = input;
  const { workspaceId, locationId } = request;
  const missing = prepared.lines.find((line) => line.priceCents === null);
  if (missing) {
    throw new InventoryError(
      409,
      `“${missing.name}” no tiene precio en la tienda: pídele a la tienda que lo publique con precio.`,
    );
  }
  const amountCents = prepared.totalCents;
  const minCents = Math.max(MIN_ONLINE_CENTS, input.minCents ?? 0);
  if (prepared.subtotalCents < minCents || amountCents < MIN_ONLINE_CENTS) {
    throw new InventoryError(
      400,
      `El pedido mínimo para pagar en línea es de ${formatCents(minCents)} (sin contar el envío)`,
    );
  }
  const { tokens } = await loadFreshTokens(db, provider, { workspaceId, locationId });
  const now = serverNow();
  const ticketId = ticketsOf(db, workspaceId).doc().id;
  // Hexadecimal: va en el `external_reference` de Mercado Pago (sólo letras, números, - y _).
  const intentId = randomBytes(12).toString("hex");
  const expiresAt = now + (input.acceptDelayed ? ORDER_DELAYED_TTL_MS : ORDER_TTL_MS);
  const draft: OrderDraft = {
    ticketId,
    customerName: request.customer.customerName,
    customerPhone: request.customer.customerPhone,
    customerEmail: request.customer.customerEmail ?? null,
    note: request.customer.note,
    whatsappOptIn: request.customer.whatsappOptIn,
    lines: prepared.lines.map((line) => ({ ...line, priceCents: line.priceCents ?? 0 })),
    subtotalCents: prepared.subtotalCents,
    fulfillment: prepared.fulfillment,
    totalCents: amountCents,
    acceptDelayed: input.acceptDelayed,
  };
  const checkout = await provider.createCheckout(tokens, {
    externalReference: externalReference(workspaceId, intentId),
    amountCents,
    title: `Pedido ${ticketCode(ticketId)} · ${prepared.storefront.title}`,
    notificationUrl: input.notificationUrl(provider.id, locationId),
    backUrl: await input.backUrl(ticketId),
    expiresAt,
    payerEmail: draft.customerEmail,
    excludeDelayedMethods: !input.acceptDelayed,
  });
  await db
    .collection("paymentIntents")
    .doc(intentDocId(workspaceId, intentId))
    .set({
      workspaceId,
      provider: provider.id,
      locationId,
      target: { kind: "order", id: null },
      amountCents,
      currency: "MXN",
      checkoutId: checkout.checkoutId,
      checkoutUrl: checkout.url,
      expiresAt: checkout.expiresAt,
      status: "open",
      payments: {},
      createdAt: now,
      createdByName: null,
      updatedAt: now,
      orderDraft: draft,
      orderTicketId: null,
      orderSaleId: null,
    });
  return { ticketId, url: checkout.url, amountCents, expiresAt: checkout.expiresAt };
}

/**
 * El pedido de un ticket que todavía no existe (el pago va en camino): para que el seguimiento
 * diga "estamos confirmando tu pago" en vez de "no existe".
 */
export async function findPendingOrder(
  db: Firestore,
  workspaceId: string,
  ticketId: string,
): Promise<{
  status: string;
  expiresAt: number;
  amountCents: number;
  locationId: string;
  /** El enlace sirve todavía para reintentar el pago. */
  retryUrl: string | null;
} | null> {
  const found = await db
    .collection("paymentIntents")
    .where("orderDraft.ticketId", "==", ticketId)
    .limit(3)
    .get();
  const intent = found.docs
    .map((doc) => doc.data())
    .find((data) => data.workspaceId === workspaceId);
  if (!intent) return null;
  return {
    status: String(intent.status),
    expiresAt: num(intent.expiresAt),
    amountCents: num(intent.amountCents),
    locationId: String(intent.locationId),
    retryUrl:
      intent.status === "open" && num(intent.expiresAt) > serverNow()
        ? text(intent.checkoutUrl)
        : null,
  };
}

// ------------------------------------------------------------------------------ aplicar el pago

class DuplicateEvent extends Error {}
class AlreadySold extends Error {}

function readIntentPayments(value: unknown): Record<string, IntentPayment> {
  const out: Record<string, IntentPayment> = {};
  if (!value || typeof value !== "object") return out;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const parsed = intentPaymentSchema.safeParse(raw);
    if (parsed.success) out[key] = parsed.data;
  }
  return out;
}

/** Qué piezas con serie hay para el pedido (las de esa ubicación y calidad, en existencia). */
async function pickUnits(
  db: Firestore,
  workspaceId: string,
  locationId: string,
  line: OrderDraft["lines"][number],
): Promise<string[]> {
  const found = await db
    .collection("workspaces")
    .doc(workspaceId)
    .collection("units")
    .where("productId", "==", line.productId)
    .where("locationId", "==", locationId)
    .where("status", "==", "in_stock")
    .where("condition", "==", line.condition)
    .limit(line.qty)
    .get();
  return found.docs.map((doc) => doc.id);
}

/**
 * Lo que se vende del pedido. Las piezas sin serie salen aunque no alcance (queda en negativo con
 * su aviso, "avisa y no bloquea"); las de serie se toman de las que hay y lo que falte va como
 * concepto con su aviso, para que el total siga siendo lo cobrado.
 */
async function saleLinesFor(
  db: Firestore,
  workspaceId: string,
  locationId: string,
  draft: OrderDraft,
): Promise<{ lines: SaleLineInput[]; extraLines: SaleExtraLine[]; warnings: string[] }> {
  const root = db.collection("workspaces").doc(workspaceId);
  const products = await Promise.all(
    draft.lines.map((line) => root.collection("products").doc(line.productId).get()),
  );
  const lines: SaleLineInput[] = [];
  const extraLines: SaleExtraLine[] = [];
  const warnings: string[] = [];
  for (const [index, line] of draft.lines.entries()) {
    const serialized = products[index]?.data()?.serialized === true;
    if (!serialized) {
      lines.push({
        productId: line.productId,
        condition: line.condition,
        qty: line.qty,
        unitIds: [],
        unitPriceCents: line.priceCents,
      });
      continue;
    }
    const unitIds = await pickUnits(db, workspaceId, locationId, line);
    if (unitIds.length > 0) {
      lines.push({
        productId: line.productId,
        condition: line.condition,
        qty: unitIds.length,
        unitIds,
        unitPriceCents: line.priceCents,
      });
    }
    const missing = line.qty - unitIds.length;
    if (missing > 0) {
      extraLines.push({
        lineId: `x${index}${shortId().slice(0, 8)}`,
        description: `${line.name} (sin serie disponible)`,
        qty: missing,
        unitPriceCents: line.priceCents,
        kind: null,
      });
      warnings.push(
        `No había ${missing} pieza${missing === 1 ? "" : "s"} con serie de “${line.name}”: se cobró como concepto. Consíguela o reembolsa desde tu cuenta.`,
      );
    }
  }
  if ((draft.fulfillment.feeCents ?? 0) > 0) {
    extraLines.push({
      lineId: `xs${shortId().slice(0, 8)}`,
      description: SHIPPING_LINE_LABEL,
      qty: 1,
      unitPriceCents: draft.fulfillment.feeCents ?? 0,
      kind: "shipping",
    });
  }
  return { lines, extraLines, warnings };
}

type OrderContext = {
  workspaceId: string;
  provider: PaymentProviderId;
  payment: NormalizedPayment;
  intentId: string;
  intentRef: DocumentReference;
  intent: Data;
  draft: OrderDraft;
};

/**
 * `applyPayment` de un pedido cobrado al pedir que todavía no tiene venta (18.5):
 *
 * - aprobado → en UNA transacción crea la venta (misma lógica que `/api/sales`, vendedor "Tienda
 *   en línea"), su abono `online` y el ticket ligado (o liga el que esperaba su OXXO).
 * - pendiente con OXXO → el ticket "Esperando pago", sin venta ni descuento.
 * - vencido (`cancelled`) → cancela ese ticket.
 * - lo demás sólo queda en la bitácora.
 *
 * La validación de referencia, cobrador y monto ya la hizo `applyPayment` antes de llamar aquí.
 */
export async function applyOrderPayment(
  db: Firestore,
  context: OrderContext,
): Promise<ApplyPaymentResult | "retry"> {
  const { payment, intent } = context;
  const now = serverNow();
  const previous = readIntentPayments(intent.payments)[payment.externalPaymentId];
  const effect = paymentEffect(previous, payment, now);
  if (effect.creditCents > 0) return sellOrder(db, context);
  if (payment.status === "pending" && !text(intent.orderTicketId)) {
    return holdOrder(db, context);
  }
  if (payment.status === "cancelled" && text(intent.orderTicketId)) {
    return expireOrder(db, context);
  }
  return recordOnly(db, context);
}

function eventRefOf(db: Firestore, context: OrderContext) {
  return db
    .collection("workspaces")
    .doc(context.workspaceId)
    .collection("paymentEvents")
    .doc(paymentEventId(context.provider, context.payment));
}

function eventData(
  context: OrderContext,
  outcome: string,
  credit: number,
  debit: number,
  now: number,
) {
  const { payment } = context;
  return {
    provider: context.provider,
    externalPaymentId: payment.externalPaymentId,
    status: payment.status,
    amountCents: payment.amountCents,
    refundedCents: payment.refundedCents,
    intentId: context.intentId,
    locationId: String(context.intent.locationId),
    outcome,
    creditCents: credit,
    debitCents: debit,
    at: now,
  };
}

async function recordOnly(db: Firestore, context: OrderContext): Promise<ApplyPaymentResult> {
  const eventRef = eventRefOf(db, context);
  return db.runTransaction(async (transaction) => {
    const [event, intentSnapshot] = await Promise.all([
      transaction.get(eventRef),
      transaction.get(context.intentRef),
    ]);
    if (event.exists) return { outcome: "duplicate" as const };
    const intent = intentSnapshot.data() ?? context.intent;
    const now = serverNow();
    const payments = readIntentPayments(intent.payments);
    const effect = paymentEffect(payments[context.payment.externalPaymentId], context.payment, now);
    transaction.set(eventRef, eventData(context, "recorded", 0, 0, now));
    transaction.update(context.intentRef, {
      status: nextIntentStatus({ status: intent.status }, context.payment, effect),
      payments: { ...payments, [context.payment.externalPaymentId]: effect.record },
      updatedAt: now,
    });
    return { outcome: "recorded" as const };
  });
}

/** OXXO generado: el ticket "Esperando pago" (se ve en el tablero; sin venta ni descuento). */
async function holdOrder(db: Firestore, context: OrderContext): Promise<ApplyPaymentResult> {
  const { draft, workspaceId } = context;
  const eventRef = eventRefOf(db, context);
  const ticketRef = ticketsOf(db, workspaceId).doc(draft.ticketId);
  const locationId = String(context.intent.locationId);
  return db.runTransaction(async (transaction) => {
    const [event, intentSnapshot, ticket] = await Promise.all([
      transaction.get(eventRef),
      transaction.get(context.intentRef),
      transaction.get(ticketRef),
    ]);
    if (event.exists) return { outcome: "duplicate" as const };
    const intent = intentSnapshot.data() ?? context.intent;
    const now = serverNow();
    const payments = readIntentPayments(intent.payments);
    const effect = paymentEffect(payments[context.payment.externalPaymentId], context.payment, now);
    transaction.set(eventRef, eventData(context, "recorded", 0, 0, now));
    transaction.update(context.intentRef, {
      status: nextIntentStatus({ status: intent.status }, context.payment, effect),
      payments: { ...payments, [context.payment.externalPaymentId]: effect.record },
      orderTicketId: draft.ticketId,
      pendingAt: now,
      updatedAt: now,
    });
    if (!ticket.exists) {
      transaction.set(ticketRef, {
        ...ticketDoc({
          storefrontId: `${workspaceId}__${locationId}`,
          locationId,
          customer: draft,
          lines: draft.lines,
          fulfillment: draft.fulfillment,
          totalCents: draft.totalCents,
          now,
        }),
        payment: {
          status: "pending",
          intentId: context.intentId,
          method: "online",
          updatedAt: now,
        },
        orderIntentId: context.intentId,
      });
      return { outcome: "recorded" as const, newTicketId: draft.ticketId };
    }
    return { outcome: "recorded" as const };
  });
}

/** La ficha de OXXO venció sin pagarse: el ticket que esperaba se cancela solo (D-P9). */
async function expireOrder(db: Firestore, context: OrderContext): Promise<ApplyPaymentResult> {
  const { draft, workspaceId } = context;
  const eventRef = eventRefOf(db, context);
  const ticketRef = ticketsOf(db, workspaceId).doc(draft.ticketId);
  return db.runTransaction(async (transaction) => {
    const [event, intentSnapshot, ticketSnapshot] = await Promise.all([
      transaction.get(eventRef),
      transaction.get(context.intentRef),
      transaction.get(ticketRef),
    ]);
    if (event.exists) return { outcome: "duplicate" as const };
    const intent = intentSnapshot.data() ?? context.intent;
    const now = serverNow();
    const payments = readIntentPayments(intent.payments);
    const effect = paymentEffect(payments[context.payment.externalPaymentId], context.payment, now);
    transaction.set(eventRef, eventData(context, "recorded", 0, 0, now));
    transaction.update(context.intentRef, {
      status: nextIntentStatus({ status: intent.status }, context.payment, effect),
      payments: { ...payments, [context.payment.externalPaymentId]: effect.record },
      updatedAt: now,
    });
    const ticket = ticketSnapshot.data();
    const open = ticket && !ticket.saleId && !["delivered", "cancelled"].includes(ticket.status);
    if (!open) return { outcome: "recorded" as const };
    transaction.update(ticketRef, {
      status: "cancelled",
      payment: null,
      staffNote: "El pago en OXXO o efectivo venció sin pagarse: el pedido se canceló solo.",
      updatedAt: now,
      updatedByName: ONLINE_STORE_SELLER.name,
    });
    return { outcome: "recorded" as const, cancelledTicketId: draft.ticketId };
  });
}

/** Pago aprobado: la venta, su abono y el ticket, todo en la transacción de `createSale`. */
async function sellOrder(
  db: Firestore,
  context: OrderContext,
  attempt = 0,
): Promise<ApplyPaymentResult | "retry"> {
  const { workspaceId, payment, draft } = context;
  const locationId = String(context.intent.locationId);
  const label = PAYMENT_PROVIDER_LABELS[context.provider];
  const eventRef = eventRefOf(db, context);
  const ticketRef = ticketsOf(db, workspaceId).doc(draft.ticketId);
  const {
    lines,
    extraLines,
    warnings: lineWarnings,
  } = await saleLinesFor(db, workspaceId, locationId, draft);
  const now = serverNow();
  const effect = paymentEffect(
    readIntentPayments(context.intent.payments)[payment.externalPaymentId],
    payment,
    now,
  );
  const payments: SalePayment[] = [
    {
      at: payment.approvedAt ?? now,
      amountCents: effect.creditCents,
      method: "online",
      byName: label,
      reference: payment.externalPaymentId,
    },
    ...(effect.debitCents > 0
      ? [
          {
            at: now,
            amountCents: -effect.debitCents,
            method: "online" as const,
            byName: label,
            reference: payment.externalPaymentId,
          },
        ]
      : []),
  ];
  let ticketClosed = false;
  let ticketExists = false;
  let sold: { saleId: string; folio: string } | null = null;
  try {
    sold = await createSale(
      db,
      {
        workspaceId,
        actorUid: ONLINE_STORE_SELLER.uid,
        actorName: ONLINE_STORE_SELLER.name,
        sale: {
          locationId,
          origin: "normal",
          customerId: null,
          lines,
          paidCents: 0,
          method: "other",
          reference: null,
          notes: `Pedido en línea ${ticketCode(draft.ticketId)}`,
        },
      },
      {
        quotationId: null,
        fromTicket: draft.ticketId,
        customer: { name: draft.customerName, phone: draft.customerPhone },
        extraLines,
        discountCents: 0,
        discountReason: null,
        payments,
        strictStock: false,
        read: async (transaction) => {
          const [event, intentSnapshot, ticket] = await Promise.all([
            transaction.get(eventRef),
            transaction.get(context.intentRef),
            transaction.get(ticketRef),
          ]);
          if (event.exists) throw new DuplicateEvent();
          if (text(intentSnapshot.data()?.orderSaleId)) throw new AlreadySold();
          ticketExists = ticket.exists;
          ticketClosed = ticket.data()?.status === "cancelled";
        },
        write: (transaction, sale) => {
          const totalCents = draft.totalCents;
          const paidCents = effect.creditCents - effect.debitCents;
          const warnings = [...lineWarnings, ...sale.warnings];
          const alert = paymentAlert({
            effect,
            payment,
            targetOpen: !ticketClosed,
            paidCents,
            totalCents,
          });
          transaction.set(
            eventRef,
            eventData(context, "applied", effect.creditCents, effect.debitCents, now),
          );
          transaction.update(context.intentRef, {
            status: nextIntentStatus(
              { status: context.intent.status as PaymentIntent["status"] },
              payment,
              effect,
            ),
            payments: {
              ...readIntentPayments(context.intent.payments),
              [payment.externalPaymentId]: effect.record,
            },
            orderTicketId: draft.ticketId,
            orderSaleId: sale.saleId,
            updatedAt: now,
          });
          const saleRef = db
            .collection("workspaces")
            .doc(workspaceId)
            .collection("sales")
            .doc(sale.saleId);
          const saleExtra = {
            ...(warnings.length > 0
              ? {
                  notes: [`Pedido en línea ${ticketCode(draft.ticketId)}`, ...warnings].join(" · "),
                }
              : {}),
            ...(alert
              ? {
                  paymentAlert: {
                    kind: alert,
                    at: now,
                    reference: payment.externalPaymentId,
                    amountCents: effect.debitCents || effect.creditCents,
                  },
                }
              : {}),
          };
          // Firestore rechaza un `update` vacío: sólo si hay aviso o nota.
          if (Object.keys(saleExtra).length > 0) transaction.update(saleRef, saleExtra);
          const ticketPayment = {
            status: ticketPaymentStatus(paidCents, totalCents),
            intentId: context.intentId,
            method: "online",
            updatedAt: now,
          };
          const staffNote = warnings.length > 0 ? warnings.join(" ") : null;
          if (!ticketExists) {
            transaction.set(ticketRef, {
              ...ticketDoc({
                storefrontId: `${workspaceId}__${locationId}`,
                locationId,
                customer: draft,
                lines: draft.lines,
                fulfillment: draft.fulfillment,
                totalCents,
                now,
              }),
              saleId: sale.saleId,
              payment: ticketPayment,
              orderIntentId: context.intentId,
              ...(staffNote ? { staffNote } : {}),
            });
          } else if (!ticketClosed) {
            transaction.update(ticketRef, {
              saleId: sale.saleId,
              payment: ticketPayment,
              ...(staffNote ? { staffNote } : {}),
              updatedAt: now,
            });
          }
        },
      },
    );
  } catch (error) {
    if (error instanceof DuplicateEvent) return { outcome: "duplicate" };
    if (error instanceof AlreadySold) return "retry";
    // Otra venta se llevó una serie entre la búsqueda y la transacción: se vuelve a buscar.
    if (error instanceof InventoryError && attempt === 0) return sellOrder(db, context, 1);
    if (error instanceof InventoryError) return keepPaidWithoutSale(db, context, error.message);
    throw error;
  }
  return {
    outcome: "applied",
    creditCents: effect.creditCents,
    debitCents: effect.debitCents,
    alert: null,
    locationId,
    target: { kind: "sale", id: sold.saleId, folio: sold.folio },
    eventId: eventRef.id,
    newTicketId: ticketExists ? undefined : draft.ticketId,
  };
}

/**
 * La venta no se pudo hacer (el punto se archivó, por ejemplo). El pago es real: queda en el
 * ticket como pagado con la explicación, y el punto vende a mano o reembolsa.
 */
async function keepPaidWithoutSale(
  db: Firestore,
  context: OrderContext,
  reason: string,
): Promise<ApplyPaymentResult> {
  const { draft, workspaceId } = context;
  const eventRef = eventRefOf(db, context);
  const ticketRef = ticketsOf(db, workspaceId).doc(draft.ticketId);
  const locationId = String(context.intent.locationId);
  return db.runTransaction(async (transaction) => {
    const [event, intentSnapshot, ticket] = await Promise.all([
      transaction.get(eventRef),
      transaction.get(context.intentRef),
      transaction.get(ticketRef),
    ]);
    if (event.exists) return { outcome: "duplicate" as const };
    const intent = intentSnapshot.data() ?? context.intent;
    const now = serverNow();
    const payments = readIntentPayments(intent.payments);
    const effect = paymentEffect(payments[context.payment.externalPaymentId], context.payment, now);
    const staffNote = `Se pagó en línea (${context.payment.externalPaymentId}) pero no se pudo hacer la venta: ${reason} Véndelo a mano o reembolsa desde tu cuenta.`;
    transaction.set(eventRef, eventData(context, "recorded", 0, 0, now));
    transaction.update(context.intentRef, {
      status: nextIntentStatus({ status: intent.status }, context.payment, effect),
      payments: { ...payments, [context.payment.externalPaymentId]: effect.record },
      orderTicketId: draft.ticketId,
      updatedAt: now,
    });
    const payment = {
      status: "paid",
      intentId: context.intentId,
      method: "online",
      updatedAt: now,
    };
    if (ticket.exists) {
      transaction.update(ticketRef, { payment, staffNote, updatedAt: now });
      return { outcome: "recorded" as const };
    }
    transaction.set(ticketRef, {
      ...ticketDoc({
        storefrontId: `${workspaceId}__${locationId}`,
        locationId,
        customer: draft,
        lines: draft.lines,
        fulfillment: draft.fulfillment,
        totalCents: draft.totalCents,
        now,
      }),
      payment,
      staffNote,
      orderIntentId: context.intentId,
    });
    return { outcome: "recorded" as const, newTicketId: draft.ticketId };
  });
}
