import { z } from "zod";

/**
 * Condición de una pieza (§4.2, D-4.6). `in_repair` la pone la Fase 5 al mandar a reparar; al
 * recibir sólo se eligen las otras cinco.
 */
export const CONDITIONS = ["good", "detail", "repairable", "in_repair", "scrap", "parts"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const RECEIVE_CONDITIONS = ["good", "detail", "repairable", "scrap", "parts"] as const;
export type ReceiveCondition = (typeof RECEIVE_CONDITIONS)[number];

export const CONDITION_LABELS: Record<Condition, string> = {
  good: "Bueno",
  detail: "Con detalle",
  repairable: "Reparable",
  in_repair: "En reparación",
  scrap: "Merma",
  parts: "Para piezas",
};

export const CONDITION_HINTS: Record<ReceiveCondition, string> = {
  good: "Listo para vender",
  detail: "Funciona, con detalle estético",
  repairable: "Hay que repararlo",
  scrap: "No sirve: va a $0",
  parts: "Se vende por partes",
};

/** Id del documento de stock agregado: `{productId}__{condition}__{locationId}`. */
export function stockDocId(productId: string, condition: Condition, locationId: string): string {
  return `${productId}__${condition}__${locationId}`;
}

/** Serie o IMEI: lo que teclea la pistola, sin espacios ni `/` (es id de `serialIndex`). */
export const SERIAL_PATTERN = /^[!-.0-~]{1,64}$/;

export function normalizeSerial(raw: string): string | null {
  const serial = raw.trim();
  return SERIAL_PATTERN.test(serial) ? serial : null;
}

export const stockSchema = z.object({
  id: z.string(),
  productId: z.string(),
  condition: z.enum(CONDITIONS),
  locationId: z.string(),
  qty: z.number().int(),
  updatedAt: z.number().nullable().optional(),
});
export type StockEntry = z.infer<typeof stockSchema>;

export const UNIT_STATUSES = ["in_stock", "assigned", "sold", "written_off"] as const;
export type UnitStatus = (typeof UNIT_STATUSES)[number];

export const unitSchema = z.object({
  id: z.string(),
  productId: z.string(),
  serial: z.string(),
  condition: z.enum(CONDITIONS),
  locationId: z.string(),
  purchaseOrderId: z.string().nullable(),
  lineId: z.string().nullable(),
  status: z.enum(UNIT_STATUSES),
  receivedAt: z.number(),
});
export type Unit = z.infer<typeof unitSchema>;

export const MOVEMENT_TYPES = ["receive", "cost_adjust"] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const movementSchema = z.object({
  id: z.string(),
  type: z.enum(MOVEMENT_TYPES),
  productId: z.string().nullable(),
  productIds: z.array(z.string()).optional(),
  unitIds: z.array(z.string()).optional(),
  qty: z.number().int(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  condition: z.enum(CONDITIONS).nullable(),
  purchaseOrderId: z.string().nullable(),
  lineId: z.string().nullable(),
  actorUid: z.string(),
  actorName: z.string().nullable(),
  at: z.number(),
});
export type StockMovement = z.infer<typeof movementSchema>;
