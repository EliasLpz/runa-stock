import { z } from "zod";

/** `vendor`: a quien se le compra (un mayorista, el de los lotes). `repair`: técnico al que se manda a
 * reparar (Fase 5 lo usa como ubicación `repair:{supplierId}`). */
export const SUPPLIER_TYPES = ["vendor", "repair"] as const;
export type SupplierType = (typeof SUPPLIER_TYPES)[number];

export const SUPPLIER_TYPE_LABELS: Record<SupplierType, string> = {
  vendor: "Proveedor",
  repair: "Técnico / reparación",
};

export const supplierSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  type: z.enum(SUPPLIER_TYPES),
  /** Persona con quien se trata. */
  contact: z.string().max(120).nullable(),
  phone: z.string().max(30).nullable().default(null),
  email: z.string().max(120).nullable().default(null),
  /** Dónde está: para ir a recoger o mandar a reparar. */
  address: z.string().max(200).nullable().default(null),
  notes: z.string().max(1000).nullable(),
  createdAt: z.number(),
  updatedAt: z.number().nullable().optional(),
  archivedAt: z.number().nullable(),
});
export type Supplier = z.infer<typeof supplierSchema>;

export const supplierInputSchema = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(80, "Máximo 80 caracteres"),
  type: z.enum(SUPPLIER_TYPES),
  contact: z.string().trim().max(120, "Máximo 120 caracteres"),
  phone: z.string().trim().max(30, "Máximo 30 caracteres"),
  email: z
    .string()
    .trim()
    .max(120, "Máximo 120 caracteres")
    .refine(
      (value) => value === "" || z.string().email().safeParse(value).success,
      "Correo inválido",
    ),
  address: z.string().trim().max(200, "Máximo 200 caracteres"),
  notes: z.string().trim().max(1000, "Máximo 1000 caracteres"),
});
export type SupplierInput = z.infer<typeof supplierInputSchema>;
