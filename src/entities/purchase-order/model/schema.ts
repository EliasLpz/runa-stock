import { z } from "zod";
import { CONDITIONS } from "@/entities/inventory/model/schema";

/**
 * Orden de compra (D-4.1): una compra, de una pieza suelta o de un lote surtido. Líneas `item`
 * (costo por pieza conocido) o `bundle` (sólo el total del lote; el contenido se descubre al
 * recibir). Todo se escribe por `/api/inventory/*`: el servidor mantiene a la vez el documento
 * completo (`purchaseOrders`, sólo admin de la principal) y su espejo sin costos
 * (`purchaseOrderViews`, admin y operaciones de la principal), porque las reglas no ocultan campos.
 */
export const PURCHASE_ORDER_STATUSES = ["draft", "receiving", "closed"] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

export const PURCHASE_ORDER_STATUS_LABELS: Record<PurchaseOrderStatus, string> = {
  draft: "Borrador",
  receiving: "Recibiendo",
  closed: "Cerrada",
};

export const LINE_KINDS = ["item", "bundle"] as const;
export type LineKind = (typeof LINE_KINDS)[number];

export const LINE_KIND_LABELS: Record<LineKind, string> = {
  item: "Pieza o piezas con costo conocido",
  bundle: "Lote surtido (sólo el total)",
};

/** `open`: se le pueden seguir recibiendo piezas, falta prorratear. `allocated`: ya prorrateada. */
export const BUNDLE_ALLOCATION = ["open", "allocated"] as const;

export const MAX_LINES = 100;
export const MAX_ORDER_PHOTOS = 6;

const centsField = z.number().int().nonnegative();

/**
 * Ajustes 4 (contar primero, revisar a tu ritmo): lo contado al llegar queda "por revisar" dentro
 * de la orden, fuera del inventario. Clasificarlo (bueno, con detalle…) lo mete al inventario y ya
 * se vende; mientras la orden siga abierta, lo contado se corrige libremente.
 */
export const pendingCountSchema = z.object({
  productId: z.string(),
  qty: z.number().int().nonnegative(),
});
export type PendingCount = z.infer<typeof pendingCountSchema>;

/**
 * Quién contó (Ajustes 10, conteo entre varios): neto de lo que cada persona sumó o quitó de "por
 * revisar" de un producto. Es historia del conteo: clasificar no lo cambia. Una corrección de otra
 * persona puede dejar su neto en negativo ("quitó 1").
 */
export const countedBySchema = z.object({
  productId: z.string(),
  uid: z.string(),
  name: z.string().nullable(),
  qty: z.number().int(),
});
export type CountedBy = z.infer<typeof countedBySchema>;

/** Resumen sin costos de lo ya clasificado (para verlo y deshacerlo desde la orden). */
export const classifiedCountSchema = z.object({
  productId: z.string(),
  condition: z.enum(CONDITIONS),
  qty: z.number().int().nonnegative(),
});
export type ClassifiedCount = z.infer<typeof classifiedCountSchema>;

/** Línea tal como vive en `purchaseOrders` (con costos). */
export const lineSchema = z.object({
  lineId: z.string().min(1),
  kind: z.enum(LINE_KINDS),
  label: z.string().max(120),
  productId: z.string().nullable(),
  qty: z.number().int().positive().nullable(),
  unitCostCents: centsField.nullable(),
  bundleTotalCents: centsField.nullable(),
  /** Piezas ya clasificadas (en el inventario). */
  receivedQty: z.number().int().nonnegative(),
  allocation: z.enum(BUNDLE_ALLOCATION).nullable(),
  allocatedAt: z.number().nullable(),
  /** Contadas y sin clasificar: no están en el inventario. */
  pending: z.array(pendingCountSchema).default([]),
  classified: z.array(classifiedCountSchema).default([]),
  countedBy: z.array(countedBySchema).default([]),
});
export type PurchaseOrderLine = z.infer<typeof lineSchema>;

export const purchaseOrderSchema = z.object({
  id: z.string(),
  folio: z.string(),
  supplierId: z.string().nullable(),
  purchasedAt: z.number(),
  /** Lo que de verdad se pagó (puede no cuadrar con la suma de líneas: se avisa). */
  totalPaidCents: centsField.nullable().optional(),
  status: z.enum(PURCHASE_ORDER_STATUSES),
  notes: z.string().nullable(),
  photos: z.array(z.string()),
  lines: z.array(
    lineSchema.extend({
      unitCostCents: centsField.nullable().optional(),
      bundleTotalCents: centsField.nullable().optional(),
    }),
  ),
  createdAt: z.number(),
  createdBy: z.string(),
  updatedAt: z.number().nullable(),
  closedAt: z.number().nullable(),
  /** `entry`: la armó una entrada de inventario directa (Ajustes 2), no una compra capturada. */
  origin: z.literal("entry").optional(),
});
/** Orden leída por el cliente: completa (admin) o espejo sin costos (operaciones). */
export type PurchaseOrder = z.infer<typeof purchaseOrderSchema>;

/** Lo que manda el formulario (precios ya en centavos). */
export const lineInputSchema = z.discriminatedUnion("kind", [
  z.object({
    lineId: z.string().max(40).optional(),
    kind: z.literal("item"),
    label: z.string().trim().max(120).default(""),
    productId: z.string().min(1).max(128),
    qty: z.number().int().positive().max(100_000),
    unitCostCents: centsField.max(10_000_000_000),
  }),
  z.object({
    lineId: z.string().max(40).optional(),
    kind: z.literal("bundle"),
    label: z.string().trim().min(1, "Ponle nombre al lote").max(120),
    bundleTotalCents: centsField.max(10_000_000_000),
  }),
]);
export type LineInput = z.infer<typeof lineInputSchema>;

export const purchaseOrderInputSchema = z.object({
  supplierId: z.string().max(128).nullable(),
  purchasedAt: z.number().int().positive(),
  totalPaidCents: centsField.max(100_000_000_000),
  notes: z.string().trim().max(2000).default(""),
  photos: z.array(z.string().url().max(2000)).max(MAX_ORDER_PHOTOS).default([]),
  lines: z.array(lineInputSchema).min(1, "Agrega al menos una línea").max(MAX_LINES),
});
export type PurchaseOrderInput = z.infer<typeof purchaseOrderInputSchema>;

/** Costo comprometido de una línea: piezas × costo, o el total del lote. */
export function lineCostCents(line: {
  kind: LineKind;
  qty?: number | null;
  unitCostCents?: number | null;
  bundleTotalCents?: number | null;
}): number {
  if (line.kind === "bundle") return line.bundleTotalCents ?? 0;
  return (line.qty ?? 0) * (line.unitCostCents ?? 0);
}

/** Suma de líneas contra lo pagado; diferente de 0 = avisar. */
export function paidDifferenceCents(order: {
  totalPaidCents?: number | null;
  lines: Array<Parameters<typeof lineCostCents>[0]>;
}): number {
  const lines = order.lines.reduce((sum, line) => sum + lineCostCents(line), 0);
  return (order.totalPaidCents ?? 0) - lines;
}

/** Piezas por revisar de una línea (o de toda la orden). */
export function pendingQty(line: { pending?: PendingCount[] }): number {
  return (line.pending ?? []).reduce((sum, entry) => sum + entry.qty, 0);
}

export function orderPendingQty(order: { lines: Array<{ pending?: PendingCount[] }> }): number {
  return order.lines.reduce((sum, line) => sum + pendingQty(line), 0);
}

/** Folio legible por bodega: OC-0001. */
export function formatFolio(sequence: number): string {
  return `OC-${String(sequence).padStart(4, "0")}`;
}
