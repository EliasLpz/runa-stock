import { z } from "zod";

/**
 * Personas que no son clientes ni proveedores pero con quien se trata: el encargado de un punto,
 * un socio, alguien de confianza. Viven en el Directorio junto a clientes y proveedores.
 */
export const CONTACT_ROLES = ["manager", "partner", "other"] as const;
export type ContactRole = (typeof CONTACT_ROLES)[number];

export const CONTACT_ROLE_LABELS: Record<ContactRole, string> = {
  manager: "Encargado",
  partner: "Socio",
  other: "Otro",
};

export const contactSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  role: z.enum(CONTACT_ROLES),
  phone: z.string().max(30).nullable().default(null),
  email: z.string().max(120).nullable().default(null),
  address: z.string().max(200).nullable().default(null),
  notes: z.string().max(1000).nullable().default(null),
  createdAt: z.number(),
  updatedAt: z.number().nullable().optional(),
  archivedAt: z.number().nullable(),
});
export type Contact = z.infer<typeof contactSchema>;

export const contactInputSchema = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(80, "Máximo 80 caracteres"),
  role: z.enum(CONTACT_ROLES),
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
export type ContactInput = z.infer<typeof contactInputSchema>;
