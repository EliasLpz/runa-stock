import { doc, getDocs, onSnapshot, query, where, writeBatch } from "firebase/firestore";
import { basePersonDoc, discountDoc, peopleApi, type Person } from "@/entities/person";
import { authedFetch } from "@/shared/api/authed-fetch";
import { firestore } from "@/shared/api/firebase";
import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import {
  CUSTOMER_LINKS_COLLECTION,
  customerLinkId,
  parseCustomerLink,
  type Customer,
  type CustomerInput,
} from "../model/schema";

export const customerLinksApi =
  createWorkspaceSubcollectionApi<Record<string, unknown>>(CUSTOMER_LINKS_COLLECTION);

/**
 * Clientes de una ubicación, o de todas con `locationId === null` (sólo el admin de la bodega
 * principal; las reglas rechazan la consulta sin filtro de ubicación a cualquier otro rol).
 */
export function subscribeCustomers(
  workspaceId: string,
  locationId: string | null,
  onChange: (customers: Customer[]) => void,
  onError: (error: Error) => void,
): () => void {
  return customerLinksApi.subscribe(
    workspaceId,
    (items) =>
      onChange(
        items
          .map(({ id, ...data }) => parseCustomerLink(id, data))
          .filter((customer): customer is Customer => customer !== null)
          .sort((a, b) => a.name.localeCompare(b.name, "es")),
      ),
    onError,
    ...(locationId ? [where("locationId", "==", locationId)] : []),
  );
}

/** Datos propios del vínculo: todo menos el nombre, que es el de la ficha. */
function linkFields(input: CustomerInput) {
  const base = basePersonDoc(input);
  return {
    phone: base.phone,
    email: base.email,
    address: base.address,
    location: base.location,
    notes: base.notes,
    ...discountDoc(input),
    preferred: input.preferred,
  };
}

export type RegisterCustomerResult = {
  customerId: string;
  /** El teléfono ya era de una ficha del Directorio: se le sumó esta ubicación. */
  linked: boolean;
  /** Nombre con que quedó (el de la ficha si ya existía). */
  name: string;
};

/**
 * Alta de un cliente en una ubicación (`POST /api/customers`). Si el teléfono ya es de alguien
 * del Directorio, se le suma esta ubicación con el nombre de esa ficha; `personId` (sólo el admin
 * de la principal, que ve el Directorio) elige la ficha a mano.
 */
export function registerCustomer(
  workspaceId: string,
  locationId: string,
  input: CustomerInput,
  personId: string | null = null,
): Promise<RegisterCustomerResult> {
  return authedFetch<RegisterCustomerResult>("/api/customers", {
    method: "POST",
    body: JSON.stringify({ workspaceId, locationId, personId, input }),
  });
}

/**
 * Datos del cliente en su ubicación. Con `rename` (sólo el admin de la principal), además cambia
 * el nombre en la ficha y en todos sus vínculos: es una sola persona.
 */
export async function updateCustomer(
  workspaceId: string,
  customer: Pick<Customer, "id" | "linkId" | "name">,
  input: CustomerInput,
  rename = false,
): Promise<void> {
  const now = Date.now();
  const name = input.name.trim();
  if (!rename || name === customer.name) {
    await customerLinksApi.update(workspaceId, customer.linkId, {
      ...linkFields(input),
      updatedAt: now,
    });
    return;
  }
  const batch = writeBatch(firestore);
  batch.update(doc(customerLinksApi.getCollectionRef(workspaceId), customer.linkId), {
    ...linkFields(input),
    name,
    updatedAt: now,
  });
  await renameLinks(workspaceId, customer.id, name, now, batch, customer.linkId);
  batch.update(doc(peopleApi.getCollectionRef(workspaceId), customer.id), {
    name,
    updatedAt: now,
  });
  await batch.commit();
}

async function renameLinks(
  workspaceId: string,
  personId: string,
  name: string,
  now: number,
  batch: ReturnType<typeof writeBatch>,
  skipLinkId: string | null = null,
) {
  const links = await getDocs(
    query(customerLinksApi.getCollectionRef(workspaceId), where("personId", "==", personId)),
  );
  for (const link of links.docs) {
    if (link.id === skipLinkId || link.data().name === name) continue;
    batch.update(link.ref, { name, updatedAt: now });
  }
}

/** Archivar al cliente en su ubicación: deja de salir ahí; la ficha y sus otros lugares siguen. */
export function setCustomerArchived(
  workspaceId: string,
  linkId: string,
  archived: boolean,
): Promise<void> {
  return customerLinksApi.update(workspaceId, linkId, {
    archivedAt: archived ? Date.now() : null,
    updatedAt: Date.now(),
  });
}

/**
 * Directorio (admin de la principal): deja los vínculos de la ficha como dice su lista de
 * ubicaciones. Una ubicación nueva nace con los datos de la ficha; una que se quita se archiva
 * (sus ventas siguen apuntando a ella) y una que vuelve se desarchiva con lo que tenía. El nombre
 * se copia a todos.
 */
export async function syncCustomerLinks(
  workspaceId: string,
  personId: string,
  person: Pick<
    Person,
    "name" | "phone" | "email" | "address" | "location" | "notes" | "customerLocationIds"
  >,
  actorUid: string,
): Promise<void> {
  const now = Date.now();
  const linksRef = customerLinksApi.getCollectionRef(workspaceId);
  const existing = new Map(
    (await getDocs(query(linksRef, where("personId", "==", personId)))).docs.map((snapshot) => [
      snapshot.id,
      snapshot.data(),
    ]),
  );
  const wanted = new Set(person.customerLocationIds);
  const batch = writeBatch(firestore);
  let writes = 0;
  for (const locationId of wanted) {
    const id = customerLinkId(locationId, personId);
    const current = existing.get(id);
    if (!current) {
      batch.set(doc(linksRef, id), {
        personId,
        locationId,
        name: person.name,
        phone: person.phone,
        email: person.email,
        address: person.address,
        location: person.location,
        notes: null,
        discountPct: null,
        discountReason: null,
        preferred: false,
        createdAt: now,
        createdBy: actorUid,
        archivedAt: null,
      });
      writes += 1;
    } else if (current.archivedAt || current.name !== person.name) {
      batch.update(doc(linksRef, id), { name: person.name, archivedAt: null, updatedAt: now });
      writes += 1;
    }
  }
  for (const [id, current] of existing) {
    if (wanted.has(String(current.locationId))) continue;
    const patch: Record<string, unknown> = {};
    if (!current.archivedAt) patch.archivedAt = now;
    if (current.name !== person.name) patch.name = person.name;
    if (Object.keys(patch).length === 0) continue;
    batch.update(doc(linksRef, id), { ...patch, updatedAt: now });
    writes += 1;
  }
  if (writes > 0) await batch.commit();
}

/** Un cliente en su ubicación (el detalle de una venta o una cotización, Ajustes 8). */
export function subscribeCustomerLink(
  workspaceId: string,
  locationId: string,
  personId: string,
  onChange: (customer: Customer | null) => void,
  onError: (error: Error) => void,
): () => void {
  const id = customerLinkId(locationId, personId);
  return onSnapshot(
    doc(firestore, "workspaces", workspaceId, CUSTOMER_LINKS_COLLECTION, id),
    (snapshot) => onChange(snapshot.exists() ? parseCustomerLink(id, snapshot.data()) : null),
    onError,
  );
}
