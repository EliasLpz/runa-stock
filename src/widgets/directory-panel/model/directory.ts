import { CONTACT_ROLE_LABELS, type Contact } from "@/entities/contact";
import type { Customer } from "@/entities/customer";
import { SUPPLIER_TYPE_LABELS, type Supplier } from "@/entities/supplier";

export const DIRECTORY_KINDS = ["customer", "supplier", "contact"] as const;
export type DirectoryKind = (typeof DIRECTORY_KINDS)[number];

export const DIRECTORY_KIND_LABELS: Record<DirectoryKind, string> = {
  customer: "Clientes",
  supplier: "Proveedores",
  contact: "Contactos",
};

/** Una fila del Directorio: la misma forma para un cliente, un proveedor o un contacto. */
export type DirectoryEntry = {
  key: string;
  kind: DirectoryKind;
  id: string;
  name: string;
  /** "Cliente · Punto Norte", "Proveedor", "Encargado"… */
  tag: string;
  /** Persona con quien se habla (sólo proveedores la tienen aparte del nombre). */
  person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  archived: boolean;
};

/**
 * Junta las tres libretas en una lista ordenada por nombre. No copia ni migra nada: cada quien
 * sigue en su colección y se edita donde siempre.
 */
export function buildDirectory(
  customers: Customer[],
  suppliers: Supplier[],
  contacts: Contact[],
  locationName: (locationId: string) => string,
): DirectoryEntry[] {
  const entries: DirectoryEntry[] = [
    ...customers.map((customer) => ({
      key: `customer:${customer.id}`,
      kind: "customer" as const,
      id: customer.id,
      name: customer.name,
      tag: `Cliente · ${locationName(customer.locationId)}`,
      person: null,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      notes: customer.notes,
      archived: Boolean(customer.archivedAt),
    })),
    ...suppliers.map((supplier) => ({
      key: `supplier:${supplier.id}`,
      kind: "supplier" as const,
      id: supplier.id,
      name: supplier.name,
      tag: SUPPLIER_TYPE_LABELS[supplier.type],
      person: supplier.contact,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      notes: supplier.notes,
      archived: Boolean(supplier.archivedAt),
    })),
    ...contacts.map((contact) => ({
      key: `contact:${contact.id}`,
      kind: "contact" as const,
      id: contact.id,
      name: contact.name,
      tag: CONTACT_ROLE_LABELS[contact.role],
      person: null,
      phone: contact.phone,
      email: contact.email,
      address: contact.address,
      notes: contact.notes,
      archived: Boolean(contact.archivedAt),
    })),
  ];
  return entries.sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Lo que se busca de cada fila: nombre, persona, teléfono (con o sin espacios), correo, etc. */
export function directorySearchFields(entry: DirectoryEntry): (string | null)[] {
  return [
    entry.name,
    entry.tag,
    entry.person,
    entry.phone,
    entry.phone?.replace(/\D/g, "") ?? null,
    entry.email,
    entry.address,
    entry.notes,
  ];
}
