import { z } from "zod";

/**
 * Cliente (de Runa, sin campos fiscales). Pertenece a la ubicación donde se dio de alta
 * (`locationId`): lo ven quien vende ahí y el admin de la bodega principal.
 */
export const customerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  phone: z.string().max(30).nullable(),
  email: z.string().max(120).nullable(),
  address: z.string().max(200).nullable().default(null),
  /**
   * Descuento acordado con este cliente (patrón de Runa Forge): un porcentaje mayor que cero ES la
   * marca. Es sugerencia: la venta y la cotización lo enseñan, nunca lo aplican solas.
   */
  discountPct: z.number().int().min(0).max(100).nullable().default(null),
  /** Por qué lo tiene ("cliente frecuente", "familia"): quien vende sabe si sigue vigente. */
  discountReason: z.string().max(80).nullable().default(null),
  notes: z.string().max(1000).nullable(),
  locationId: z.string().min(1),
  createdAt: z.number(),
  createdBy: z.string().nullable().optional(),
  updatedAt: z.number().nullable().optional(),
  archivedAt: z.number().nullable(),
});
export type Customer = z.infer<typeof customerSchema>;

export const customerInputSchema = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(120, "Máximo 120 caracteres"),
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
  discountPct: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || (/^\d{1,3}$/.test(value) && Number(value) <= 100),
      "Un número entero de 0 a 100",
    ),
  discountReason: z.string().trim().max(80, "Máximo 80 caracteres"),
  notes: z.string().trim().max(1000, "Máximo 1000 caracteres"),
});
export type CustomerInput = z.infer<typeof customerInputSchema>;

/** `true` si el cliente tiene un descuento acordado. */
export function hasCustomerDiscount(customer: Pick<Customer, "discountPct">): boolean {
  return (customer.discountPct ?? 0) > 0;
}

/** "10 % · Cliente frecuente" para enseñarlo junto al cliente. */
export function customerDiscountLabel(customer: Pick<Customer, "discountPct" | "discountReason">) {
  if (!hasCustomerDiscount(customer)) return null;
  return customer.discountReason
    ? `${customer.discountPct} % · ${customer.discountReason}`
    : `${customer.discountPct} %`;
}
