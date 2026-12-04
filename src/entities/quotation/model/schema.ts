import { z } from "zod";
import { CONDITIONS, type Condition } from "@/entities/inventory/model/schema";
import {
  MAX_SALE_LINES,
  MAX_SALE_PRICE_CENTS,
  MANUAL_PAYMENT_METHODS,
  onlineCheckoutSchema,
  pointChargeSchema,
  refundLogEntrySchema,
  paymentAlertSchema,
  paymentReferenceInputSchema,
  salePaymentSchema,
} from "@/entities/sale/model/schema";
import { shareLogSchema, shareTokenSchema } from "@/entities/shared-doc/model/schema";

/**
 * Cotizaciones grandes (§4.6, D-8.1 a D-8.5): borrador → emitida → aprobada | rechazada. Al emitir
 * queda congelada (sólo el servidor la escribe); al aprobarse se vuelve una venta `quotation`.
 * Todo en centavos enteros.
 */
export const QUOTATION_STATUSES = ["draft", "sent", "approved", "rejected"] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  draft: "Borrador",
  sent: "Emitida",
  approved: "Aprobada",
  rejected: "Rechazada",
};

/** Condiciones que se pueden cotizar (lo que está en reparación no se vende). */
export const QUOTABLE_CONDITIONS = CONDITIONS.filter(
  (condition): condition is Exclude<Condition, "in_repair"> => condition !== "in_repair",
);

export const DEFAULT_VALID_DAYS = 15;
export const DAY_MS = 24 * 60 * 60 * 1000;

export const quotationLineSchema = z.object({
  lineId: z.string(),
  kind: z.enum(["product", "free"]),
  productId: z.string().nullable(),
  /** Nombre del producto (congelado) o el texto del concepto libre. */
  description: z.string(),
  condition: z.enum(CONDITIONS).nullable(),
  serialized: z.boolean(),
  qty: z.number().int(),
  unitPriceCents: z.number().int(),
});
export type QuotationLine = z.infer<typeof quotationLineSchema>;

export const quotationSchema = z.object({
  id: z.string(),
  folio: z.string(),
  locationId: z.string(),
  locationName: z.string(),
  status: z.enum(QUOTATION_STATUSES),
  customerId: z.string(),
  customerName: z.string().nullable(),
  customerPhone: z.string().nullable(),
  lines: z.array(quotationLineSchema),
  subtotalCents: z.number().int(),
  discountCents: z.number().int(),
  /**
   * Descuento en porcentaje (Ajustes 8, como Runa Forge): de él sale `discountCents` sobre el
   * subtotal. `null` en las de antes, que se capturaron en pesos.
   */
  discountPct: z.number().nullable().default(null),
  discountReason: z.string().nullable(),
  totalCents: z.number().int(),
  /**
   * IVA incluido con el que se desglosa (Ajustes 8), congelado al guardar desde Documentos PDF:
   * cambiar la tasa mañana no reescribe una cotización que el cliente ya tiene. `null` en las de
   * antes (se desglosan con la tasa vigente).
   */
  taxPct: z.number().nullable().default(null),
  validDays: z.number().int(),
  /** Se fija al emitir: emitida + `validDays`. */
  validUntil: z.number().nullable(),
  terms: z.string().nullable(),
  notes: z.string().nullable(),
  paidCents: z.number().int(),
  payments: z.array(salePaymentSchema),
  /** Fase 18: aviso de un pago en línea (ver la venta). */
  paymentAlert: paymentAlertSchema.nullable().default(null),
  onlineCheckout: onlineCheckoutSchema.nullable().default(null).catch(null),
  pointCharge: pointChargeSchema.nullable().default(null).catch(null),
  refundLog: z.array(refundLogEntrySchema).default([]).catch([]),
  saleId: z.string().nullable(),
  saleFolio: z.string().nullable(),
  /** Ticket de la tienda del que salió (D-12.3). */
  ticketId: z.string().nullable().default(null),
  createdBy: z.string(),
  createdByName: z.string().nullable(),
  createdAt: z.number(),
  issuedAt: z.number().nullable(),
  issuedByName: z.string().nullable(),
  approvedAt: z.number().nullable(),
  approvedByName: z.string().nullable(),
  rejectedAt: z.number().nullable(),
  rejectedByName: z.string().nullable(),
  rejectReason: z.string().nullable(),
  updatedAt: z.number().nullable().optional(),
  /** Fase 20: enlace público vigente (sólo emitida) y los últimos envíos por WhatsApp. */
  shareToken: shareTokenSchema,
  shareLog: shareLogSchema,
});
export type Quotation = z.infer<typeof quotationSchema>;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value ? value : null));

/** Lo que manda el cliente al guardar un borrador. */
export const quotationLineInputSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("product"),
    productId: z.string().min(1).max(128),
    condition: z
      .enum(CONDITIONS)
      .refine((condition) => condition !== "in_repair", "Lo que está en reparación no se cotiza"),
    qty: z.number().int().min(1).max(10_000),
    unitPriceCents: z.number().int().min(0).max(MAX_SALE_PRICE_CENTS),
  }),
  z.object({
    kind: z.literal("free"),
    description: z.string().trim().min(1, "Describe el concepto").max(200),
    qty: z.number().int().min(1).max(10_000),
    unitPriceCents: z.number().int().min(0).max(MAX_SALE_PRICE_CENTS),
  }),
]);
export type QuotationLineInput = z.infer<typeof quotationLineInputSchema>;

export const quotationInputSchema = z
  .object({
    locationId: z.string().min(1).max(128),
    customerId: z.string().min(1).max(128),
    lines: z.array(quotationLineInputSchema).min(1).max(MAX_SALE_LINES),
    /** Porcentaje sobre el subtotal, hasta dos decimales. */
    discountPct: z
      .number()
      .min(0)
      .max(100)
      .refine((value) => Math.round(value * 100) === value * 100, "Hasta dos decimales"),
    discountReason: optionalText(200),
    validDays: z.number().int().min(1).max(365),
    terms: optionalText(2000),
    notes: optionalText(500),
    /** Sólo al crearla: el ticket de la tienda que se convierte en cotización. */
    ticketId: z.string().min(1).max(128).optional(),
  })
  .refine((input) => input.discountPct === 0 || input.discountReason !== null, {
    message: "El descuento lleva motivo",
    path: ["discountReason"],
  });
export type QuotationInput = z.infer<typeof quotationInputSchema>;

export const quotationPaymentInputSchema = z.object({
  amountCents: z.number().int().min(1).max(10_000_000_000),
  method: z.enum(MANUAL_PAYMENT_METHODS),
  /** Fase 17: folio de la terminal o del banco (opcional). */
  reference: paymentReferenceInputSchema,
});

export function formatQuotationFolio(sequence: number): string {
  return `C-${String(sequence).padStart(4, "0")}`;
}

/** Descuento en centavos de un porcentaje sobre el subtotal (se redondea una sola vez). */
export function discountFromPct(subtotalCents: number, discountPct: number): number {
  if (discountPct <= 0 || subtotalCents <= 0) return 0;
  return Math.min(subtotalCents, Math.round((subtotalCents * discountPct) / 100));
}

/** "Descuento 10% (Cliente frecuente)": la etiqueta del descuento en pantalla y en el PDF. */
export function discountLabel(
  quotation: Pick<Quotation, "discountPct" | "discountReason">,
): string {
  const pct =
    quotation.discountPct !== null && quotation.discountPct > 0
      ? `Descuento ${Number(quotation.discountPct.toFixed(2))}%`
      : "Descuento";
  return quotation.discountReason ? `${pct} (${quotation.discountReason})` : pct;
}

/** Porcentaje de un descuento que se guardó en pesos (las de antes de Ajustes 8). */
export function legacyDiscountPct(
  quotation: Pick<Quotation, "discountPct" | "discountCents" | "subtotalCents">,
): number {
  if (quotation.discountPct !== null) return quotation.discountPct;
  if (quotation.discountCents <= 0 || quotation.subtotalCents <= 0) return 0;
  return Math.round((quotation.discountCents / quotation.subtotalCents) * 10_000) / 100;
}

/** Subtotal, total (con descuento) de unas líneas. El descuento no deja el total negativo. */
export function quotationTotals(
  lines: Array<Pick<QuotationLine, "qty" | "unitPriceCents">>,
  discountCents: number,
): { subtotalCents: number; discountCents: number; totalCents: number } {
  const subtotalCents = lines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0);
  const discount = Math.min(Math.max(0, discountCents), subtotalCents);
  return { subtotalCents, discountCents: discount, totalCents: subtotalCents - discount };
}

/** "Por cobrar" sólo cuenta en las aprobadas (D-8.4); las demás no comprometen nada. */
export function quotationReceivableCents(
  quotation: Pick<Quotation, "status" | "totalCents" | "paidCents">,
): number {
  return quotation.status === "approved"
    ? Math.max(0, quotation.totalCents - quotation.paidCents)
    : 0;
}

/** Emitida con la vigencia vencida (sólo se avisa: se puede aprobar igual). */
export function quotationExpired(
  quotation: Pick<Quotation, "status" | "validUntil">,
  now: number,
): boolean {
  return quotation.status === "sent" && quotation.validUntil !== null && now > quotation.validUntil;
}

/** Una línea de producto por producto + condición (así se vuelve venta sin chocar). */
export function duplicateProductLine(lines: QuotationLineInput[]): boolean {
  const seen = new Set<string>();
  for (const line of lines) {
    if (line.kind !== "product") continue;
    const key = `${line.productId}|${line.condition}`;
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}
