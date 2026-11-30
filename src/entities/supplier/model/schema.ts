import { z } from "zod";
import {
  personBaseInputSchema,
  personRoles,
  SUPPLIER_TYPES,
  type Person,
  type PersonLocation,
  type SupplierType,
} from "@/entities/person";

export { SUPPLIER_TYPE_LABELS, SUPPLIER_TYPES } from "@/entities/person";
export type { SupplierType } from "@/entities/person";

/** Proveedor o técnico: una ficha del Directorio con ese papel (Ajustes 3). */
export type Supplier = {
  id: string;
  name: string;
  type: SupplierType;
  /** Persona con quien se trata. */
  contact: string | null;
  phone: string | null;
  email: string | null;
  /** Dónde está: para ir a recoger o mandar a reparar. */
  address: string | null;
  location: PersonLocation | null;
  notes: string | null;
  /** La ficha tiene además otro papel (cliente, encargado…): archivarla la quita de todo. */
  hasOtherRoles: boolean;
  createdAt: number;
  updatedAt?: number | null;
  archivedAt: number | null;
};

/** La vista de proveedor de una ficha, o `null` si la ficha no es proveedor. */
export function toSupplier(person: Person): Supplier | null {
  if (!person.supplier) return null;
  return {
    id: person.id,
    name: person.name,
    type: person.supplierType ?? "vendor",
    contact: person.contactPerson,
    phone: person.phone,
    email: person.email,
    address: person.address,
    location: person.location,
    notes: person.notes,
    hasOtherRoles: personRoles(person).length > 1,
    createdAt: person.createdAt,
    updatedAt: person.updatedAt,
    archivedAt: person.archivedAt,
  };
}

export const supplierInputSchema = personBaseInputSchema.extend({
  type: z.enum(SUPPLIER_TYPES),
  contact: z.string().trim().max(120, "Máximo 120 caracteres"),
});
export type SupplierInput = z.infer<typeof supplierInputSchema>;
