import { z } from "zod";

/**
 * Condición de una pieza (§4.2, D-4.6). `in_repair` la pone la Fase 5 al mandar a reparar; al
 * recibir sólo se eligen las otras. `new` (Fase 26, D-26.1) va arriba de `good`: nuevo, sin uso;
 * `good` es lo usado que está listo para venderse. Lo guardado antes de la Fase 26 sigue igual.
 */
export const CONDITIONS = [
  "new",
  "good",
  "detail",
  "repairable",
  "in_repair",
  "scrap",
  "parts",
] as const;
export type Condition = (typeof CONDITIONS)[number];

export const RECEIVE_CONDITIONS = [
  "new",
  "good",
  "detail",
  "repairable",
  "scrap",
  "parts",
] as const;
export type ReceiveCondition = (typeof RECEIVE_CONDITIONS)[number];

/** Con lo que entra lo recibido si la bodega no dijo otra cosa (D-26.3). */
export const DEFAULT_RECEIVE_CONDITION = "good" as const;
/** Lo que la bodega puede elegir como valor inicial al recibir (D-26.3). */
export const RECEIVE_DEFAULT_OPTIONS = ["good", "new"] as const;
export type ReceiveDefault = (typeof RECEIVE_DEFAULT_OPTIONS)[number];

/** `settings.receiveCondition` de la bodega → con qué entra lo recibido; sin él, Bueno. */
export function receiveDefaultFrom(
  settings: Record<string, unknown> | null | undefined,
): ReceiveDefault {
  return settings?.receiveCondition === "new" ? "new" : DEFAULT_RECEIVE_CONDITION;
}

export const CONDITION_LABELS: Record<Condition, string> = {
  new: "Nuevo",
  good: "Bueno",
  detail: "Con detalle",
  repairable: "Reparable",
  in_repair: "En reparación",
  scrap: "Merma",
  parts: "Para piezas",
};

export const CONDITION_HINTS: Record<ReceiveCondition, string> = {
  new: "Sin uso, en su empaque",
  good: "Usado, listo para vender",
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

/** Condiciones a las que se reclasifica: todas menos `in_repair`, que sólo la ponen las
 * reparaciones. Reclasificar a Nuevo corrige un error al clasificar. */
export const RECLASSIFY_CONDITIONS = RECEIVE_CONDITIONS;

/** Con las que vuelve una reparación: lo reparado ya no es nuevo (D-26.5). */
export const REPAIR_RETURN_CONDITIONS = ["good", "detail", "repairable", "scrap", "parts"] as const;

/** Ubicación de un técnico (D-5.3). */
export const REPAIR_LOCATION_PREFIX = "repair:";
export const WRITTEN_OFF_LOCATION_ID = "written_off";

export function repairLocationId(supplierId: string): string {
  return `${REPAIR_LOCATION_PREFIX}${supplierId}`;
}

export function isRepairLocation(locationId: string): boolean {
  return locationId.startsWith(REPAIR_LOCATION_PREFIX);
}

export function repairSupplierId(locationId: string): string | null {
  return isRepairLocation(locationId) ? locationId.slice(REPAIR_LOCATION_PREFIX.length) : null;
}

/** En camino a un punto (Fase 6, D-6.3): `transit:{transferId}`. */
export const TRANSIT_LOCATION_PREFIX = "transit:";

export function transitLocationId(transferId: string): string {
  return `${TRANSIT_LOCATION_PREFIX}${transferId}`;
}

export function isTransitLocation(locationId: string): boolean {
  return locationId.startsWith(TRANSIT_LOCATION_PREFIX);
}

/** Lo vendido (Fase 7): la unidad guarda `lastLocationId` y `saleId`. */
export const SOLD_LOCATION_ID = "sold";

/** Ubicación donde hay inventario que se puede mover a mano (principal o punto). */
export function isStockLocation(locationId: string): boolean {
  return (
    locationId.length > 0 &&
    !isRepairLocation(locationId) &&
    !isTransitLocation(locationId) &&
    locationId !== WRITTEN_OFF_LOCATION_ID &&
    locationId !== SOLD_LOCATION_ID
  );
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
  repairId: z.string().nullable().optional(),
  writeOffReason: z.string().nullable().optional(),
  writtenOffAt: z.number().nullable().optional(),
  saleId: z.string().nullable().optional(),
  transferId: z.string().nullable().optional(),
});
export type Unit = z.infer<typeof unitSchema>;

export const MOVEMENT_TYPES = [
  "receive",
  /** Ajustes 4: piezas clasificadas por error que regresan a "por revisar" en su orden. */
  "receive_undo",
  "cost_adjust",
  "reclassify",
  "repair_send",
  "repair_return",
  "write_off",
  "transfer_send",
  "transfer_receive",
  "transfer_return",
  "sale",
  "sale_cancel",
] as const;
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
  /** Reclasificación y reparaciones: condición de origen. */
  fromCondition: z.enum(CONDITIONS).nullable().optional(),
  reason: z.string().nullable().optional(),
  repairId: z.string().nullable().optional(),
  transferId: z.string().nullable().optional(),
  saleId: z.string().nullable().optional(),
  purchaseOrderId: z.string().nullable().optional(),
  lineId: z.string().nullable().optional(),
  actorUid: z.string(),
  actorName: z.string().nullable(),
  at: z.number(),
});
export type StockMovement = z.infer<typeof movementSchema>;

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  receive: "Recepción",
  receive_undo: "Regresó a por revisar",
  cost_adjust: "Ajuste de costo",
  reclassify: "Reclasificación",
  repair_send: "A reparación",
  repair_return: "Vuelta de reparación",
  write_off: "Baja",
  transfer_send: "Asignación enviada",
  transfer_receive: "Asignación recibida",
  transfer_return: "Devolución de punto",
  sale: "Venta",
  sale_cancel: "Venta cancelada",
};
