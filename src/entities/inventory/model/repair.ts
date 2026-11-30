import { z } from "zod";
import { CONDITIONS } from "./schema";

/** Reparaciones (D-5.3): la pieza sale a `repair:{supplierId}` en `in_repair` y vuelve. */
export const REPAIR_STATUSES = ["sent", "back", "lost"] as const;
export type RepairStatus = (typeof REPAIR_STATUSES)[number];

export const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  sent: "En reparación",
  back: "Regresó",
  lost: "Perdida",
};

export const REPAIR_KINDS = ["unit", "quantity"] as const;
export type RepairKind = (typeof REPAIR_KINDS)[number];

/** Días que se espera una reparación si no se indica otra cosa (después se marca vencida). */
export const DEFAULT_REPAIR_DAYS = 14;

/**
 * `repairs/{id}` (admin de la principal, con `costCents`) y `repairViews/{id}` (el espejo sin
 * costo para operaciones). El esquema sirve para ambos: el costo es opcional.
 */
export const repairSchema = z.object({
  id: z.string(),
  folio: z.string(),
  kind: z.enum(REPAIR_KINDS),
  unitId: z.string().nullable(),
  serial: z.string().nullable(),
  productId: z.string(),
  productName: z.string(),
  qty: z.number().int(),
  supplierId: z.string(),
  supplierName: z.string(),
  fromCondition: z.enum(CONDITIONS),
  status: z.enum(REPAIR_STATUSES),
  resultCondition: z.enum(CONDITIONS).nullable(),
  costCents: z.number().int().nullable().optional(),
  hasCost: z.boolean().optional(),
  sentAt: z.number(),
  dueAt: z.number().nullable(),
  sentByName: z.string().nullable(),
  returnedAt: z.number().nullable(),
  returnedByName: z.string().nullable(),
  notes: z.string().nullable(),
  returnNotes: z.string().nullable(),
});
export type Repair = z.infer<typeof repairSchema>;

export function formatRepairFolio(sequence: number): string {
  return `REP-${String(sequence).padStart(4, "0")}`;
}

/** Vencida: sigue en el técnico y ya pasó la fecha esperada. */
export function isRepairOverdue(repair: Pick<Repair, "status" | "dueAt">, now: number): boolean {
  return repair.status === "sent" && repair.dueAt !== null && repair.dueAt < now;
}
