import { z } from "zod";
import {
  discountPctInputSchema,
  personBaseInputSchema,
  personRoles,
  type Person,
  type PersonLocation,
} from "@/entities/person";

/**
 * Cliente: una ficha del Directorio con el papel de cliente (Ajustes 3). Es de la ubicación donde
 * se dio de alta (`locationId`): lo ven quien vende ahí y el admin de la bodega principal.
 */
export type Customer = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  location: PersonLocation | null;
  /**
   * Descuento acordado (patrón de Runa Forge): un porcentaje mayor que cero ES la marca. Es
   * sugerencia: la venta y la cotización lo enseñan, nunca lo aplican solas.
   */
  discountPct: number | null;
  /** Por qué lo tiene ("cliente frecuente", "familia"): quien vende sabe si sigue vigente. */
  discountReason: string | null;
  notes: string | null;
  locationId: string;
  /** La ficha tiene además otro papel (proveedor, encargado…): archivarla la quita de todo. */
  hasOtherRoles: boolean;
  createdAt: number;
  createdBy?: string | null;
  updatedAt?: number | null;
  archivedAt: number | null;
};

/** La vista de cliente de una ficha, o `null` si la ficha no es cliente. */
export function toCustomer(person: Person): Customer | null {
  if (!person.customer || !person.customerLocationId) return null;
  return {
    id: person.id,
    name: person.name,
    phone: person.phone,
    email: person.email,
    address: person.address,
    location: person.location,
    discountPct: person.discountPct,
    discountReason: person.discountReason,
    notes: person.notes,
    locationId: person.customerLocationId,
    hasOtherRoles: personRoles(person).length > 1,
    createdAt: person.createdAt,
    createdBy: person.createdBy,
    updatedAt: person.updatedAt,
    archivedAt: person.archivedAt,
  };
}

export const customerInputSchema = personBaseInputSchema.extend({
  discountPct: discountPctInputSchema,
  discountReason: z.string().trim().max(80, "Máximo 80 caracteres"),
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
