import { z } from "zod";

/** Estados de un punto (D-2.6). `suspended` y `archived` los escribe sólo el servidor, que copia
 * el corte a `members/{uid}.suspendedLocations`. Archivar no borra nada. */
export const BRANCH_STATUSES = ["active", "suspended", "archived"] as const;
export type BranchStatus = (typeof BRANCH_STATUSES)[number];

export const BRANCH_STATUS_LABELS: Record<BranchStatus, string> = {
  active: "Activo",
  suspended: "Suspendido",
  archived: "Archivado",
};

/** Cómo paga el punto lo que se le asigna (§4.7). Es el valor por defecto de cada asignación. */
export const PAYMENT_MODES = ["credit", "consignment", "prepaid"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  credit: "Crédito (se le carga al asignar)",
  consignment: "Consignación (se le carga al vender)",
  prepaid: "Pago por adelantado",
};

export const branchSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  /** Encargado: una ficha del Directorio (Ajustes 3). `contactName` es su nombre copiado para quien
   * no lee el directorio; puntos viejos pueden traer sólo el nombre escrito a mano. */
  managerId: z.string().nullable().default(null),
  contactName: z.string().max(80).nullable(),
  phone: z.string().max(30).nullable(),
  status: z.enum(BRANCH_STATUSES),
  defaultPaymentMode: z.enum(PAYMENT_MODES),
  /** Antes (D-6.4): margen sobre el precio directo. Lo reemplaza `defaultDiscountPct`. */
  defaultMarkupPct: z.number().int().min(0).max(1000).nullable().optional(),
  /**
   * Descuento al punto (Ajustes 4): cuánto menos que el precio de la bodega (el directo o, sin él,
   * el público) se le sugiere en cada asignación. `null` = sin descuento.
   */
  defaultDiscountPct: z.number().int().min(0).max(100).nullable().optional(),
  createdAt: z.number(),
  updatedAt: z.number().nullable().optional(),
  archivedAt: z.number().nullable(),
});
export type Branch = z.infer<typeof branchSchema>;

/** Lo que el dueño o admin de la bodega captura en el formulario. */
export const branchInputSchema = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(80, "Máximo 80 caracteres"),
  /** Id de la ficha del encargado en el Directorio; vacío = sin encargado. */
  managerId: z.string(),
  contactName: z.string().trim().max(80, "Máximo 80 caracteres"),
  phone: z.string().trim().max(30, "Máximo 30 caracteres"),
  defaultPaymentMode: z.enum(PAYMENT_MODES),
  /** Texto del formulario: vacío = sin descuento; entero de 0 a 100. */
  defaultDiscountPct: z
    .string()
    .trim()
    .regex(/^(\d{1,3})?$/, "Un entero, sin %")
    .refine((value) => value === "" || Number(value) <= 100, "Máximo 100 %"),
});
export type BranchInput = z.infer<typeof branchInputSchema>;

export const BRANCH_STATUS_ACTIONS = ["suspend", "reactivate", "archive"] as const;
export type BranchStatusAction = (typeof BRANCH_STATUS_ACTIONS)[number];

const TRANSITIONS: Record<BranchStatusAction, { from: BranchStatus[]; to: BranchStatus }> = {
  suspend: { from: ["active"], to: "suspended" },
  reactivate: { from: ["suspended", "archived"], to: "active" },
  archive: { from: ["active", "suspended"], to: "archived" },
};

export function nextBranchStatus(
  current: BranchStatus,
  action: BranchStatusAction,
): BranchStatus | null {
  const transition = TRANSITIONS[action];
  return transition.from.includes(current) ? transition.to : null;
}
