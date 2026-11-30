import { z } from "zod";
import { PAYMENT_MODES } from "@/entities/branch/model/schema";
import { CONDITIONS, type Condition } from "@/entities/inventory/model/schema";

/**
 * Asignaciones a puntos (§4.5, D-6.1 a D-6.5). `draft → sent → received`; el stock sale de la
 * principal al enviar (queda en tránsito) y entra al punto cuando el punto la recibe. Lo devuelto
 * se lleva en cada línea; todo devuelto = `returned`.
 */
export const TRANSFER_STATUSES = ["draft", "sent", "received", "returned", "cancelled"] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

export const TRANSFER_STATUS_LABELS: Record<TransferStatus, string> = {
  draft: "Borrador",
  sent: "En camino",
  received: "Recibida",
  returned: "Devuelta",
  cancelled: "Cancelada",
};

export const MAX_TRANSFER_LINES = 100;
export const MAX_PRICE_CENTS = 100_000_000;

/** Condiciones que se asignan (D-6.5: también merma y para piezas); no lo que está en reparación. */
export const ASSIGNABLE_CONDITIONS = CONDITIONS.filter((condition) => condition !== "in_repair");

export const transferLineSchema = z.object({
  lineId: z.string(),
  productId: z.string(),
  productName: z.string(),
  condition: z.enum(CONDITIONS),
  qty: z.number().int(),
  unitIds: z.array(z.string()),
  serials: z.array(z.string()),
  /** Precio a punto por pieza, congelado al asignar (D-6.1). */
  branchPriceCents: z.number().int(),
  returnedQty: z.number().int(),
  returnedUnitIds: z.array(z.string()),
  /** Lo que el punto ya vendió de esta línea (Fase 7; consignación FIFO, D-7.5). */
  soldQty: z.number().int().default(0),
  soldUnitIds: z.array(z.string()).default([]),
});
export type TransferLine = z.infer<typeof transferLineSchema>;

export const transferReturnSchema = z.object({
  at: z.number(),
  byName: z.string().nullable(),
  reason: z.string().nullable(),
  amountCents: z.number().int(),
  lines: z.array(
    z.object({ lineId: z.string(), qty: z.number().int(), unitIds: z.array(z.string()) }),
  ),
});
export type TransferReturn = z.infer<typeof transferReturnSchema>;

export const transferSchema = z.object({
  id: z.string(),
  folio: z.string(),
  toLocationId: z.string(),
  toLocationName: z.string(),
  paymentMode: z.enum(PAYMENT_MODES),
  status: z.enum(TRANSFER_STATUSES),
  lines: z.array(transferLineSchema),
  totalCents: z.number().int(),
  notes: z.string().nullable(),
  createdAt: z.number(),
  createdByName: z.string().nullable(),
  sentAt: z.number().nullable(),
  sentByName: z.string().nullable(),
  receivedAt: z.number().nullable(),
  receivedByName: z.string().nullable(),
  returns: z.array(transferReturnSchema),
  updatedAt: z.number().nullable(),
});
export type Transfer = z.infer<typeof transferSchema>;

/** Lo que manda el cliente al crear, editar o enviar una asignación. */
export const transferLineInputSchema = z.object({
  productId: z.string().min(1).max(128),
  condition: z
    .enum(CONDITIONS)
    .refine((condition) => condition !== "in_repair", "Lo que está en reparación no se asigna"),
  qty: z.number().int().min(1).max(10_000),
  /** Series que van (sólo productos serializados): tantas como `qty`. */
  unitIds: z.array(z.string().min(1).max(128)).max(100).default([]),
  branchPriceCents: z.number().int().min(0).max(MAX_PRICE_CENTS),
});
export type TransferLineInput = z.infer<typeof transferLineInputSchema>;

export const transferInputSchema = z.object({
  toLocationId: z.string().min(1).max(128),
  paymentMode: z.enum(PAYMENT_MODES),
  notes: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .default(null)
    .transform((value) => (value ? value : null)),
  lines: z.array(transferLineInputSchema).min(1).max(MAX_TRANSFER_LINES),
  /** Solicitud del punto que atiende (Fase 11, D-11.3): al enviarse queda surtida. */
  requestId: z.string().min(1).max(128).nullable().default(null),
});
export type TransferInput = z.infer<typeof transferInputSchema>;

export function formatTransferFolio(sequence: number): string {
  return `AS-${String(sequence).padStart(4, "0")}`;
}

export function transferTotalCents(lines: Array<Pick<TransferLine, "qty" | "branchPriceCents">>) {
  return lines.reduce((sum, line) => sum + line.qty * line.branchPriceCents, 0);
}

/** Piezas de la línea que siguen en el punto o en camino (ni devueltas ni vendidas). */
export function lineOutstanding(
  line: Pick<TransferLine, "qty" | "returnedQty"> & { soldQty?: number },
): number {
  return line.qty - line.returnedQty - (line.soldQty ?? 0);
}

/** Series de la línea que siguen asignadas (ni devueltas ni vendidas). */
export function lineOpenUnitIds(
  line: Pick<TransferLine, "unitIds" | "returnedUnitIds"> & { soldUnitIds?: string[] },
): string[] {
  return line.unitIds.filter(
    (id) => !line.returnedUnitIds.includes(id) && !(line.soldUnitIds ?? []).includes(id),
  );
}

/**
 * Precio a punto sugerido (D-6.4, Ajustes 4): el último que se le dio a ese punto por ese
 * producto; si no hay y el punto tiene descuento, el precio de la bodega (directo, si no el
 * público) menos ese descuento; si no, el margen heredado sobre el directo; si tampoco, la base.
 */
export function suggestBranchPrice(input: {
  lastPriceCents: number | null;
  directPriceCents: number | null;
  publicPriceCents: number | null;
  discountPct?: number | null;
  /** Heredado de antes del descuento: margen sobre el directo. */
  markupPct?: number | null;
}): number | null {
  if (input.lastPriceCents !== null) return input.lastPriceCents;
  const base = input.directPriceCents ?? input.publicPriceCents;
  if (base !== null && input.discountPct) return applyDiscount(base, input.discountPct);
  if (input.directPriceCents !== null && input.markupPct) {
    return Math.round((input.directPriceCents * (100 + input.markupPct)) / 100);
  }
  return base;
}

/** Precio menos un descuento en porcentaje, redondeado al centavo. */
export function applyDiscount(priceCents: number, discountPct: number): number {
  return Math.round((priceCents * (100 - discountPct)) / 100);
}

/** Id de `branchPrices`: el último precio a punto por producto. */
export function branchPriceDocId(branchId: string, productId: string): string {
  return `${branchId}__${productId}`;
}

/**
 * Lo que el punto pagó por producto (D-7.2): el precio a punto de su asignación recibida más
 * reciente. Es el costo contra el que el punto ve su ganancia (Ajustes 5). Lleva dos llaves por
 * línea: el producto (lo último que llegó, sea cual sea su condición) y `producto__condición`,
 * porque una pieza con detalle se asigna más barata que una buena. Léelo con `receivedPriceFor`.
 */
export function lastReceivedPrices(
  transfers: Array<Pick<Transfer, "status" | "sentAt" | "createdAt" | "lines">>,
): Record<string, number> {
  const prices: Record<string, number> = {};
  for (const transfer of [...transfers].sort(
    (a, b) => (a.sentAt ?? a.createdAt) - (b.sentAt ?? b.createdAt),
  )) {
    if (transfer.status !== "received" && transfer.status !== "returned") continue;
    for (const line of transfer.lines) {
      prices[line.productId] = line.branchPriceCents;
      prices[`${line.productId}__${line.condition}`] = line.branchPriceCents;
    }
  }
  return prices;
}

/**
 * Lo que costó al punto una pieza en esa condición. Si nunca llegó así (se reclasificó en el
 * punto), lo último que llegó del producto: es lo que de verdad pagó por ella.
 */
export function receivedPriceFor(
  prices: Record<string, number>,
  productId: string,
  condition?: Condition,
): number | null {
  return (
    (condition ? prices[`${productId}__${condition}`] : undefined) ?? prices[productId] ?? null
  );
}
