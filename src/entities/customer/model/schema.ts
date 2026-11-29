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
  notes: z.string().trim().max(1000, "Máximo 1000 caracteres"),
});
export type CustomerInput = z.infer<typeof customerInputSchema>;
