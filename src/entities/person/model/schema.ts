import { z } from "zod";

/**
 * Persona del Directorio (Ajustes 3): una sola ficha por persona, con los papeles que tenga. La
 * misma persona puede ser cliente, proveedor (o técnico), encargado de un punto y socio a la vez;
 * sin ningún papel es sólo un contacto. Ventas, cotizaciones, compras y reparaciones apuntan al id
 * de la ficha.
 *
 * Los papeles van como banderas planas (`customer`, `supplier`…) y no como lista: las reglas sólo
 * pueden probar una consulta con igualdades, y así cada pantalla pide exactamente lo suyo.
 */
export const PERSON_ROLES = ["customer", "supplier", "manager", "partner"] as const;
export type PersonRole = (typeof PERSON_ROLES)[number];

export const PERSON_ROLE_LABELS: Record<PersonRole, string> = {
  customer: "Cliente",
  supplier: "Proveedor",
  manager: "Encargado",
  partner: "Socio",
};

/** `vendor`: a quien se le compra (un mayorista, el de los lotes). `repair`: técnico al que se
 * manda a reparar (es la ubicación `repair:{personId}`). */
export const SUPPLIER_TYPES = ["vendor", "repair"] as const;
export type SupplierType = (typeof SUPPLIER_TYPES)[number];

export const SUPPLIER_TYPE_LABELS: Record<SupplierType, string> = {
  vendor: "Proveedor",
  repair: "Técnico / reparación",
};

/** Punto en el mapa (Ajustes 3): lo elige quien captura la ficha; la dirección escrita sigue
 * mandando en los PDF. */
export const personLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  label: z.string().max(300),
});
export type PersonLocation = z.infer<typeof personLocationSchema>;

export const personSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  phone: z.string().max(30).nullable().default(null),
  email: z.string().max(120).nullable().default(null),
  address: z.string().max(200).nullable().default(null),
  location: personLocationSchema.nullable().catch(null).default(null),
  notes: z.string().max(1000).nullable().default(null),
  // Cliente: es de la ubicación donde se dio de alta (lo ve quien vende ahí).
  customer: z.boolean().default(false),
  customerLocationId: z.string().nullable().default(null),
  /**
   * Descuento acordado (patrón de Runa Forge): un porcentaje mayor que cero ES la marca. Es
   * sugerencia: la venta y la cotización lo enseñan, nunca lo aplican solas.
   */
  discountPct: z.number().int().min(0).max(100).nullable().default(null),
  discountReason: z.string().max(80).nullable().default(null),
  // Proveedor o técnico.
  supplier: z.boolean().default(false),
  supplierType: z.enum(SUPPLIER_TYPES).nullable().default(null),
  /** Con quién se trata cuando la ficha es de un negocio. */
  contactPerson: z.string().max(120).nullable().default(null),
  manager: z.boolean().default(false),
  partner: z.boolean().default(false),
  createdAt: z.number(),
  createdBy: z.string().nullable().optional(),
  updatedAt: z.number().nullable().optional(),
  archivedAt: z.number().nullable().default(null),
});
export type Person = z.infer<typeof personSchema>;

const email = z
  .string()
  .trim()
  .max(120, "Máximo 120 caracteres")
  .refine(
    (value) => value === "" || z.string().email().safeParse(value).success,
    "Correo inválido",
  );

const discountPct = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || (/^\d{1,3}$/.test(value) && Number(value) <= 100),
    "Un número entero de 0 a 100",
  );

/** Lo que todas las fichas tienen, sea cual sea su papel. */
export const personBaseInputSchema = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(120, "Máximo 120 caracteres"),
  phone: z.string().trim().max(30, "Máximo 30 caracteres"),
  email,
  address: z.string().trim().max(200, "Máximo 200 caracteres"),
  location: personLocationSchema.nullable(),
  notes: z.string().trim().max(1000, "Máximo 1000 caracteres"),
});

export type PersonBaseInput = z.infer<typeof personBaseInputSchema>;

/** Ficha completa del Directorio (la edita el admin de la principal). */
export const personInputSchema = personBaseInputSchema.extend({
  customer: z.boolean(),
  customerLocationId: z.string(),
  discountPct,
  discountReason: z.string().trim().max(80, "Máximo 80 caracteres"),
  supplier: z.boolean(),
  supplierType: z.enum(SUPPLIER_TYPES),
  contactPerson: z.string().trim().max(120, "Máximo 120 caracteres"),
  manager: z.boolean(),
  partner: z.boolean(),
});
export type PersonInput = z.infer<typeof personInputSchema>;

export { discountPct as discountPctInputSchema };

/** Papeles que tiene la ficha, en el orden de `PERSON_ROLES`. */
export function personRoles(person: Pick<Person, PersonRole>): PersonRole[] {
  return PERSON_ROLES.filter((role) => person[role]);
}

/** "Cliente", "Técnico", "Encargado"… para una insignia. */
export function personRoleLabel(person: Pick<Person, "supplierType">, role: PersonRole): string {
  if (role === "supplier" && person.supplierType === "repair") return "Técnico";
  return PERSON_ROLE_LABELS[role];
}

/** Valores del formulario a partir de una ficha (o vacíos para una nueva). */
export function toPersonInput(
  person: Person | null,
  defaults: Partial<PersonInput> = {},
): PersonInput {
  return {
    name: person?.name ?? "",
    phone: person?.phone ?? "",
    email: person?.email ?? "",
    address: person?.address ?? "",
    location: person?.location ?? null,
    notes: person?.notes ?? "",
    customer: person?.customer ?? false,
    customerLocationId: person?.customerLocationId ?? "main",
    discountPct: person?.discountPct ? String(person.discountPct) : "",
    discountReason: person?.discountReason ?? "",
    supplier: person?.supplier ?? false,
    supplierType: person?.supplierType ?? "vendor",
    contactPerson: person?.contactPerson ?? "",
    manager: person?.manager ?? false,
    partner: person?.partner ?? false,
    ...(person ? {} : defaults),
  };
}
