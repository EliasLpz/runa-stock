import { z } from "zod";
import { matchesSearch } from "@/shared/lib/text";
import { CONDITIONS } from "@/entities/inventory/model/schema";
import { shareLogSchema, shareTokenSchema } from "@/entities/shared-doc/model/schema";

/**
 * Ventas (§4.6, D-7.1 a D-7.6). Una sola colección para todas las formas de vender; `origin` dice
 * de dónde salió. Todo en centavos enteros. Se cancela con movimiento inverso, nunca se borra.
 */
export const SALE_ORIGINS = ["quick", "normal", "quotation", "ticket"] as const;
export type SaleOrigin = (typeof SALE_ORIGINS)[number];

export const SALE_ORIGIN_LABELS: Record<SaleOrigin, string> = {
  quick: "Rápida",
  normal: "Normal",
  quotation: "Cotización",
  ticket: "Ticket",
};

export const SALE_STATUSES = ["completed", "cancelled"] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];

export const SALE_STATUS_LABELS: Record<SaleStatus, string> = {
  completed: "Completada",
  cancelled: "Cancelada",
};

/**
 * Métodos de un pago guardado. `online` (Fase 18) sólo lo escribe el servidor al confirmar un
 * cobro en línea (webhook): lleva `reference` = id del pago en el proveedor y `byName` = el
 * proveedor. Un reembolso o contracargo es un pago `online` negativo (D-P12).
 */
export const PAYMENT_METHODS = ["cash", "card", "transfer", "other", "online"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Los que alguien del equipo puede registrar a mano (formularios y rutas de abono). */
export const MANUAL_PAYMENT_METHODS = ["cash", "card", "transfer", "other"] as const;
export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  other: "Otro",
  online: "En línea",
};

/**
 * Referencia de un pago (Fase 17, D-17.8): folio u operación de la terminal o del banco, para cruzar
 * después contra el estado de cuenta. Opcional siempre; en efectivo no se pide.
 */
export const PAYMENT_REFERENCE_MAX = 80;

/** Lo que llega del formulario: recortada, vacía = `null`. */
export const paymentReferenceInputSchema = z
  .string()
  .trim()
  .max(PAYMENT_REFERENCE_MAX, `La referencia lleva máximo ${PAYMENT_REFERENCE_MAX} caracteres`)
  .nullable()
  .optional()
  .transform((value) => (value ? value : null));

/** ¿Este método pide referencia? El efectivo no deja rastro que cruzar. */
export function methodTakesReference(method: PaymentMethod): boolean {
  return method !== "cash";
}

export const MAX_SALE_LINES = 100;
export const MAX_SALE_PRICE_CENTS = 100_000_000;

/** De qué asignación salió cada pieza vendida en un punto (D-7.5). */
export const saleConsumptionSchema = z.object({
  transferId: z.string(),
  lineId: z.string(),
  qty: z.number().int(),
  unitIds: z.array(z.string()),
  branchPriceCents: z.number().int(),
  consignment: z.boolean(),
});
export type SaleConsumption = z.infer<typeof saleConsumptionSchema>;

export const saleLineSchema = z.object({
  lineId: z.string(),
  productId: z.string(),
  productName: z.string(),
  condition: z.enum(CONDITIONS),
  qty: z.number().int(),
  unitIds: z.array(z.string()),
  serials: z.array(z.string()),
  unitPriceCents: z.number().int(),
  /** Precio de referencia (D-7.2): directo en la principal, precio a punto en un punto. */
  refPriceCents: z.number().int().nullable(),
  consumption: z.array(saleConsumptionSchema),
});
export type SaleLine = z.infer<typeof saleLineSchema>;

/**
 * Concepto libre (de una cotización): no mueve inventario ni tiene costo. `kind: "shipping"` es el
 * envío (Fase 18.4, D-P11): en reportes va como ingreso por envíos, fuera de la utilidad.
 */
export const saleExtraLineSchema = z.object({
  lineId: z.string(),
  description: z.string(),
  qty: z.number().int(),
  unitPriceCents: z.number().int(),
  kind: z.enum(["shipping"]).nullable().default(null).catch(null),
});
export type SaleExtraLine = z.infer<typeof saleExtraLineSchema>;

export const SHIPPING_LINE_LABEL = "Envío";

/** Lo que una venta cobró de envío (sus líneas "Envío"). */
export function saleShippingCents(sale: { extraLines?: SaleExtraLine[] | null }): number {
  return (sale.extraLines ?? [])
    .filter((line) => line.kind === "shipping")
    .reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0);
}

export const salePaymentSchema = z.object({
  at: z.number(),
  amountCents: z.number().int(),
  method: z.enum(PAYMENT_METHODS),
  byName: z.string().nullable(),
  /** Fase 17: folio de la terminal o del banco; los pagos de antes no la tienen. */
  reference: z.string().nullable().default(null),
});
export type SalePayment = z.infer<typeof salePaymentSchema>;

/**
 * Aviso del cobro en línea (Fase 18): lo deja el servidor cuando un pago necesita que el punto
 * actúe en su cuenta del proveedor (pagaron de más, pagaron algo cancelado, reembolso,
 * contracargo). Nunca cancela nada solo.
 */
export const PAYMENT_ALERT_KINDS = [
  "overpaid",
  "paid_while_closed",
  "refunded",
  "charged_back",
] as const;
export const paymentAlertSchema = z.object({
  kind: z.enum(PAYMENT_ALERT_KINDS),
  at: z.number(),
  reference: z.string().nullable().default(null),
  amountCents: z.number().int(),
});
export type PaymentAlert = z.infer<typeof paymentAlertSchema>;

/**
 * Enlace de cobro en línea vigente (Fase 18, D-P8): lo deja `/api/payments/checkout` y lo quita
 * el pago o la cancelación. El intento completo vive cerrado en `paymentIntents`; esto es lo que el
 * equipo necesita para copiar el enlace otra vez.
 */
export const onlineCheckoutSchema = z.object({
  intentId: z.string(),
  provider: z.string(),
  url: z.string(),
  amountCents: z.number().int(),
  expiresAt: z.number(),
  createdAt: z.number(),
});
export type OnlineCheckout = z.infer<typeof onlineCheckoutSchema>;

/**
 * Cobro con terminal Point Smart (Fase 21, D-21.4 y D-21.5): lo deja `/api/payments/terminal` y lo
 * pone al día el webhook o "Revisar". Se queda el último, con su resultado, para enseñarlo.
 */
export const POINT_CHARGE_STATUSES = [
  "waiting",
  "check_terminal",
  "approved",
  "rejected",
  "cancelled",
  "expired",
] as const;
export type PointChargeStatus = (typeof POINT_CHARGE_STATUSES)[number];

export const pointChargeSchema = z.object({
  intentId: z.string(),
  provider: z.string(),
  orderId: z.string(),
  terminalId: z.string(),
  terminalLabel: z.string().nullable().default(null),
  amountCents: z.number().int(),
  status: z.enum(POINT_CHARGE_STATUSES).catch("waiting"),
  createdAt: z.number(),
  createdByName: z.string().nullable().default(null),
  expiresAt: z.number(),
  cancelRequestedAt: z.number().nullable().default(null),
  updatedAt: z.number().nullable().default(null),
});
export type PointCharge = z.infer<typeof pointChargeSchema>;

/**
 * Reembolso hecho desde Runa (Fase 22, D-22.3): quién, cuánto, de qué pago y por qué. El abono
 * negativo lo asienta `applyPayment`; esto guarda el motivo. Los últimos 20.
 */
export const REFUND_LOG_MAX = 20;
export const REFUND_REASON_MAX = 200;
export const refundLogEntrySchema = z.object({
  at: z.number(),
  amountCents: z.number().int(),
  reference: z.string(),
  reason: z.string(),
  byName: z.string().nullable().default(null),
});
export type RefundLogEntry = z.infer<typeof refundLogEntrySchema>;

/** ¿Sigue esperando en la terminal? (vencido = ya no, aunque el aviso no haya llegado). */
export function isPointChargePending(
  charge: Pick<PointCharge, "status" | "expiresAt"> | null | undefined,
  now: number,
): boolean {
  return (
    !!charge &&
    (charge.status === "waiting" || charge.status === "check_terminal") &&
    charge.expiresAt > now
  );
}

export const saleSchema = z.object({
  id: z.string(),
  folio: z.string(),
  locationId: z.string(),
  locationName: z.string(),
  origin: z.enum(SALE_ORIGINS),
  originId: z.string().nullable(),
  status: z.enum(SALE_STATUSES),
  customerId: z.string().nullable(),
  customerName: z.string().nullable(),
  customerPhone: z.string().nullable(),
  lines: z.array(saleLineSchema),
  /** Conceptos libres y descuento: sólo las ventas que vienen de una cotización (Fase 8). */
  extraLines: z.array(saleExtraLineSchema).default([]),
  discountCents: z.number().int().default(0),
  discountReason: z.string().nullable().default(null),
  totalCents: z.number().int(),
  paidCents: z.number().int(),
  payments: z.array(salePaymentSchema),
  paymentAlert: paymentAlertSchema.nullable().default(null),
  onlineCheckout: onlineCheckoutSchema.nullable().default(null).catch(null),
  pointCharge: pointChargeSchema.nullable().default(null).catch(null),
  refundLog: z.array(refundLogEntrySchema).default([]).catch([]),
  notes: z.string().nullable(),
  soldBy: z.string(),
  soldByName: z.string().nullable(),
  createdAt: z.number(),
  cancelledAt: z.number().nullable(),
  cancelledByName: z.string().nullable(),
  cancelReason: z.string().nullable(),
  /** Fase 20: enlace público vigente a la nota y los últimos envíos por WhatsApp. */
  shareToken: shareTokenSchema,
  shareLog: shareLogSchema,
});
export type Sale = z.infer<typeof saleSchema>;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value ? value : null));

/** Costo de lo vendido (`saleCosts/{saleId}`, sólo admin): base de la utilidad. */
export const saleCostSchema = z.object({
  id: z.string(),
  locationId: z.string(),
  totalCostCents: z.number().int(),
  pending: z.boolean(),
  createdAt: z.number(),
  cancelledAt: z.number().nullable(),
});
export type SaleCost = z.infer<typeof saleCostSchema>;

/** Lo que manda el cliente al vender. */
export const saleLineInputSchema = z.object({
  productId: z.string().min(1).max(128),
  condition: z
    .enum(CONDITIONS)
    .refine((condition) => condition !== "in_repair", "Lo que está en reparación no se vende"),
  qty: z.number().int().min(1).max(10_000),
  unitIds: z.array(z.string().min(1).max(128)).max(100).default([]),
  unitPriceCents: z.number().int().min(0).max(MAX_SALE_PRICE_CENTS),
});
export type SaleLineInput = z.infer<typeof saleLineInputSchema>;

export const saleInputSchema = z.object({
  locationId: z.string().min(1).max(128),
  origin: z.enum(["quick", "normal"]),
  customerId: z.string().min(1).max(128).nullable().default(null),
  lines: z.array(saleLineInputSchema).min(1).max(MAX_SALE_LINES),
  /** Lo que se cobró ahora (0 a total); el resto queda por cobrar. */
  paidCents: z
    .number()
    .int()
    .min(0)
    .max(MAX_SALE_PRICE_CENTS * MAX_SALE_LINES),
  method: z.enum(MANUAL_PAYMENT_METHODS),
  /** Referencia del cobro al vender (Fase 17); sólo cuenta si se cobró algo. */
  reference: paymentReferenceInputSchema,
  notes: optionalText(500),
  /** Venta al entregar un ticket de la tienda (D-12.3): queda `origin: ticket` y se liga. */
  ticketId: z.string().min(1).max(128).optional(),
  /** Con `ticketId`: además lo entrega (entregar un ticket exige su venta). */
  deliverTicket: z.boolean().optional(),
  /**
   * Con `ticketId` de un pedido con envío (Fase 18.4): el costo del envío, que entra como línea
   * "Envío" aparte (D-P11). Lo propone el ticket y quien vende lo ajusta.
   */
  shippingCents: z.number().int().min(0).max(10_000_000).optional(),
});
export type SaleInput = z.infer<typeof saleInputSchema>;

export function formatSaleFolio(sequence: number): string {
  return `V-${String(sequence).padStart(4, "0")}`;
}

export function saleTotalCents(lines: Array<Pick<SaleLine, "qty" | "unitPriceCents">>): number {
  return lines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0);
}

/** Lo que falta por cobrar (nunca negativo). */
export function saleBalanceCents(sale: Pick<Sale, "totalCents" | "paidCents">): number {
  return Math.max(0, sale.totalCents - sale.paidCents);
}

/** Cambio a regresar con "Paga con" (no se guarda, D-7.3). `null` si no alcanza. */
export function changeCents(totalCents: number, paysWithCents: number): number | null {
  return paysWithCents >= totalCents ? paysWithCents - totalCents : null;
}

/** Teléfono para `wa.me` (Fase 20: vive en `shared/lib/whatsapp`, se reexporta aquí). */
export { whatsAppNumber } from "@/shared/lib/whatsapp";

/** Búsqueda en la lista de ventas (Fase 17): folio, cliente y la referencia de cualquier pago. */
export function saleMatchesSearch(
  sale: Pick<Sale, "folio" | "customerName" | "payments">,
  query: string,
): boolean {
  if (!query.trim()) return true;
  return matchesSearch(query, [
    sale.folio,
    sale.customerName,
    ...sale.payments.map((payment) => payment.reference),
  ]);
}
