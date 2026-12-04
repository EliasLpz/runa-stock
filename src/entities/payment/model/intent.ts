import { z } from "zod";
import { orderDraftSchema } from "./order";
import { PAYMENT_PROVIDER_IDS, type NormalizedPayment } from "./provider";

/**
 * Intento de cobro en línea (Fase 18, §6.1): `paymentIntents/{wid}__{intentId}`, cerrado a todo
 * cliente. Lo crea `/api/payments/checkout` (o el pedido de la tienda en 18.5) y lo cierra
 * `applyPayment` con lo que diga el proveedor.
 */

export const INTENT_TARGET_KINDS = ["sale", "quotation", "order"] as const;
export type IntentTargetKind = (typeof INTENT_TARGET_KINDS)[number];

export const INTENT_STATUSES = [
  "open",
  "approved",
  "rejected",
  "expired",
  "refunded",
  "charged_back",
] as const;
export type IntentStatus = (typeof INTENT_STATUSES)[number];

/** Lo que el intento sabe de cada pago que cayó en él (un cliente puede pagar dos veces). */
export const intentPaymentSchema = z.object({
  amountCents: z.number().int(),
  refundedCents: z.number().int().default(0),
  status: z.string(),
  /** Ya sumó a la venta o cotización. */
  credited: z.boolean().default(false),
  at: z.number(),
});
export type IntentPayment = z.infer<typeof intentPaymentSchema>;

/** Por dónde se cobra (Fase 21): enlace en línea o terminal en mostrador. */
export const INTENT_CHANNELS = ["online", "point"] as const;
export type IntentChannel = (typeof INTENT_CHANNELS)[number];

export const paymentIntentSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  provider: z.enum(PAYMENT_PROVIDER_IDS),
  locationId: z.string(),
  target: z.object({ kind: z.enum(INTENT_TARGET_KINDS), id: z.string().nullable() }),
  channel: z.enum(INTENT_CHANNELS).default("online").catch("online"),
  /** Con `channel: "point"`: la terminal a la que se mandó. */
  terminalId: z.string().nullable().default(null),
  amountCents: z.number().int().positive(),
  currency: z.literal("MXN").default("MXN"),
  checkoutId: z.string().nullable().default(null),
  checkoutUrl: z.string().nullable().default(null),
  expiresAt: z.number(),
  status: z.enum(INTENT_STATUSES),
  payments: z.record(intentPaymentSchema).default({}),
  createdAt: z.number(),
  createdByName: z.string().nullable().default(null),
  updatedAt: z.number().nullable().default(null),
  /** Cobro al pedir (18.5): el carrito, el cliente y la entrega; `null` en los demás. */
  orderDraft: orderDraftSchema.nullable().default(null).catch(null),
  /** El ticket del pedido (existe desde que se paga o queda pendiente). */
  orderTicketId: z.string().nullable().default(null),
  /** La venta que creó el pago aprobado; desde ahí, reembolsos y demás van a ella. */
  orderSaleId: z.string().nullable().default(null),
});
export type PaymentIntent = z.infer<typeof paymentIntentSchema>;

export function parsePaymentIntent(
  id: string,
  data: Record<string, unknown> | undefined | null,
): PaymentIntent | null {
  if (!data) return null;
  const parsed = paymentIntentSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

/** Documento raíz del intento: el id lleva la bodega para que nadie cruce bodegas. */
export function intentDocId(workspaceId: string, intentId: string): string {
  return `${workspaceId}__${intentId}`;
}

/**
 * `external_reference` del cobro: `{wid}_{intentId}`. La API de Orders de Mercado Pago sólo acepta
 * letras, números, `-` y `_` (máximo 64): con `:` contesta 400. El intento es hexadecimal de 24
 * (`newIntentId` en el servidor), así que se separa por el último `_`.
 */
export function externalReference(workspaceId: string, intentId: string): string {
  return `${workspaceId}_${intentId}`;
}

/** Lee `{wid}_{intento hex}` y también el formato viejo `{wid}:{intento}` (cobros ya creados). */
export function parseExternalReference(
  value: string,
): { workspaceId: string; intentId: string } | null {
  const current = /^([A-Za-z0-9_-]{1,128})_([a-f0-9]{24})$/.exec(value);
  if (current) return { workspaceId: current[1]!, intentId: current[2]! };
  const legacy = /^([A-Za-z0-9_-]{1,128}):([A-Za-z0-9_-]{1,128})$/.exec(value);
  return legacy ? { workspaceId: legacy[1]!, intentId: legacy[2]! } : null;
}

/**
 * Id de la bitácora del webhook: un evento por pago, estado y monto reembolsado, para que el mismo
 * aviso repetido no haga nada y dos reembolsos parciales sí cuenten.
 */
export function paymentEventId(
  provider: string,
  payment: Pick<NormalizedPayment, "externalPaymentId" | "status" | "refundedCents">,
): string {
  const safeId = payment.externalPaymentId.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 200);
  return `${provider}_${safeId}_${payment.status}_${payment.refundedCents}`;
}

/** ¿Sigue sirviendo el enlace? */
export function isIntentPayable(
  intent: Pick<PaymentIntent, "status" | "expiresAt">,
  now: number,
): boolean {
  return intent.status === "open" && intent.expiresAt > now;
}

/** Mercado Pago no acepta cobros diminutos; abajo de esto se cobra en mostrador. */
export const MIN_ONLINE_CENTS = 1_000;
