import type { QueryConstraint } from "firebase/firestore";
import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import { phoneKey } from "@/shared/lib/phone";
import { toNullableText } from "@/shared/lib/text";
import { personSchema, type Person, type PersonBaseInput, type PersonInput } from "../model/schema";

/** Colección única del Directorio: clientes, proveedores, encargados y socios (Ajustes 3). */
export const PEOPLE_COLLECTION = "people";

export const peopleApi =
  createWorkspaceSubcollectionApi<Record<string, unknown>>(PEOPLE_COLLECTION);

export function parsePerson(id: string, data: Record<string, unknown>): Person | null {
  // Antes de la séptima tanda el cliente era de una sola ubicación (`customerLocationId`).
  const legacy =
    data.customerLocationIds === undefined && typeof data.customerLocationId === "string"
      ? { customerLocationIds: [data.customerLocationId] }
      : {};
  const parsed = personSchema.safeParse({ ...data, ...legacy, id });
  return parsed.success ? parsed.data : null;
}

/** Fichas que cumplen `constraints`, ordenadas por nombre. Sin filtros: sólo el admin. */
export function subscribePeople(
  workspaceId: string,
  constraints: QueryConstraint[],
  onChange: (people: Person[]) => void,
  onError: (error: Error) => void,
): () => void {
  return peopleApi.subscribe(
    workspaceId,
    (items) =>
      onChange(
        items
          .map(({ id, ...data }) => parsePerson(id, data))
          .filter((person): person is Person => person !== null)
          .sort((a, b) => a.name.localeCompare(b.name, "es")),
      ),
    onError,
    ...constraints,
  );
}

/** Campos que comparten todos los papeles. `phoneKey` es la llave con que `POST /api/customers`
 * reconoce a la misma persona aunque el teléfono se haya escrito distinto. */
export function basePersonDoc(input: PersonBaseInput) {
  return {
    name: input.name.trim(),
    phone: toNullableText(input.phone),
    phoneKey: phoneKey(input.phone),
    email: toNullableText(input.email)?.toLowerCase() ?? null,
    address: toNullableText(input.address),
    location: input.location ?? null,
    notes: toNullableText(input.notes),
  };
}

/** Descuento acordado: sin porcentaje no hay motivo. */
export function discountDoc(input: { discountPct: string; discountReason: string }) {
  const empty = input.discountPct.trim() === "";
  return {
    discountPct: empty ? null : Number(input.discountPct),
    discountReason: empty ? null : toNullableText(input.discountReason),
  };
}

/** Una ficha sin papeles, base de cualquier alta. */
export const NO_ROLES = {
  customer: false,
  customerLocationIds: [] as string[],
  supplier: false,
  supplierType: null,
  contactPerson: null,
  manager: false,
  partner: false,
} as const;

function fullDoc(input: PersonInput) {
  return {
    ...basePersonDoc(input),
    customer: input.customer,
    customerLocationIds: input.customer ? input.customerLocationIds : [],
    supplier: input.supplier,
    supplierType: input.supplier ? input.supplierType : null,
    contactPerson: input.supplier ? toNullableText(input.contactPerson) : null,
    manager: input.manager,
    partner: input.partner,
  };
}

export function createPerson(
  workspaceId: string,
  input: PersonInput,
  actorUid: string,
): Promise<string> {
  return peopleApi.create(workspaceId, {
    ...fullDoc(input),
    createdBy: actorUid,
    archivedAt: null,
  });
}

export function updatePerson(
  workspaceId: string,
  personId: string,
  input: PersonInput,
): Promise<void> {
  return peopleApi.update(workspaceId, personId, { ...fullDoc(input), updatedAt: Date.now() });
}

/** Archivar la ficha la quita de todas las listas (clientes, proveedores, encargados). */
export function setPersonArchived(
  workspaceId: string,
  personId: string,
  archived: boolean,
): Promise<void> {
  return peopleApi.update(workspaceId, personId, {
    archivedAt: archived ? Date.now() : null,
    updatedAt: Date.now(),
  });
}
