import { z } from "zod";
import {
  discountPctInputSchema,
  personBaseInputSchema,
  personLocationSchema,
  type PersonLocation,
} from "@/entities/person/model/schema";
import { parseCustomerMarketing, type CustomerMarketing } from "./marketing";

/**
 * Cliente de una ubicación (séptima tanda). La persona vive una sola vez en el Directorio
 * (`people/{personId}`); cada ubicación donde compra tiene su vínculo
 * `customerLinks/{locationId}__{personId}` con sus propios datos de contacto, descuento y notas.
 * El nombre es el de la ficha y no se edita desde el vínculo: es lo que dice "es la misma persona".
 *
 * Cada punto lee sólo sus vínculos; el admin de la principal, todos. Así un punto nunca ve el
 * Directorio, pero al dar de alta un teléfono que ya existe se le suma esa ficha sin duplicarla
 * (`POST /api/customers`).
 */
export const CUSTOMER_LINKS_COLLECTION = "customerLinks";

export function customerLinkId(locationId: string, personId: string): string {
  return `${locationId}__${personId}`;
}

export const customerLinkSchema = z.object({
  personId: z.string().min(1),
  locationId: z.string().min(1),
  name: z.string().min(1).max(120),
  phone: z.string().max(30).nullable().default(null),
  email: z.string().max(120).nullable().default(null),
  address: z.string().max(200).nullable().default(null),
  location: personLocationSchema.nullable().catch(null).default(null),
  notes: z.string().max(1000).nullable().default(null),
  discountPct: z.number().int().min(0).max(100).nullable().default(null),
  discountReason: z.string().max(80).nullable().default(null),
  /** Fase 27: en la principal se le sugiere el precio preferente del catálogo. */
  preferred: z.boolean().default(false),
  createdAt: z.number(),
  createdBy: z.string().nullable().optional(),
  updatedAt: z.number().nullable().optional(),
  archivedAt: z.number().nullable().default(null),
  /** Fase 25: promociones por correo (sólo servidor). */
  marketing: z.unknown().optional(),
});
export type CustomerLink = z.infer<typeof customerLinkSchema>;

/** Lo que ve quien vende: el vínculo, con `id` = el de la ficha (ventas y cotizaciones lo usan). */
export type Customer = {
  /** Id de la ficha del Directorio. */
  id: string;
  /** Id del vínculo (`{locationId}__{personId}`): único aunque la persona compre en dos lugares. */
  linkId: string;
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
  /**
   * Cliente preferente (Fase 27): al venderle o cotizarle en la principal, el precio sugerido es
   * el preferente del catálogo (si es más bajo). Se puede cambiar a mano, como cualquier precio.
   */
  preferred: boolean;
  notes: string | null;
  locationId: string;
  createdAt: number;
  createdBy?: string | null;
  updatedAt?: number | null;
  archivedAt: number | null;
  /** Fase 25: si aceptó promociones por correo. */
  marketing: CustomerMarketing | null;
};

export function parseCustomerLink(id: string, data: Record<string, unknown>): Customer | null {
  const parsed = customerLinkSchema.safeParse(data);
  if (!parsed.success) return null;
  const link = parsed.data;
  return {
    id: link.personId,
    linkId: id,
    name: link.name,
    phone: link.phone,
    email: link.email,
    address: link.address,
    location: link.location,
    discountPct: link.discountPct,
    discountReason: link.discountReason,
    preferred: link.preferred,
    notes: link.notes,
    locationId: link.locationId,
    createdAt: link.createdAt,
    createdBy: link.createdBy,
    updatedAt: link.updatedAt,
    archivedAt: link.archivedAt,
    marketing: parseCustomerMarketing(link.marketing),
  };
}

export const customerInputSchema = personBaseInputSchema.extend({
  discountPct: discountPctInputSchema,
  discountReason: z.string().trim().max(80, "Máximo 80 caracteres"),
  preferred: z.boolean(),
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
