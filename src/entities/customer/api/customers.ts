import { where } from "firebase/firestore";
import {
  basePersonDoc,
  discountDoc,
  NO_ROLES,
  parsePerson,
  peopleApi,
  subscribePeople,
} from "@/entities/person";
import { toCustomer, type Customer, type CustomerInput } from "../model/schema";

export function parseCustomer(id: string, data: Record<string, unknown>): Customer | null {
  const person = parsePerson(id, data);
  return person ? toCustomer(person) : null;
}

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
  const constraints = [
    where("customer", "==", true),
    ...(locationId ? [where("customerLocationId", "==", locationId)] : []),
  ];
  return subscribePeople(
    workspaceId,
    constraints,
    (people) =>
      onChange(
        people.map(toCustomer).filter((customer): customer is Customer => customer !== null),
      ),
    onError,
  );
}

function toDoc(input: CustomerInput) {
  return { ...basePersonDoc(input), ...discountDoc(input) };
}

/** Alta desde Clientes o al vender: una ficha nueva que sólo es cliente. */
export function createCustomer(
  workspaceId: string,
  locationId: string,
  input: CustomerInput,
  actorUid: string,
): Promise<string> {
  return peopleApi.create(workspaceId, {
    ...NO_ROLES,
    ...toDoc(input),
    customer: true,
    customerLocationId: locationId,
    createdBy: actorUid,
    archivedAt: null,
  });
}

/**
 * Suma el papel de cliente a una ficha que ya está en el Directorio (sexta tanda): no se duplica a
 * la persona. Sólo el admin de la principal (las reglas: `canUpdatePerson`).
 */
export function makeCustomer(
  workspaceId: string,
  personId: string,
  locationId: string,
  input: CustomerInput,
): Promise<void> {
  return peopleApi.update(workspaceId, personId, {
    ...toDoc(input),
    customer: true,
    customerLocationId: locationId,
    updatedAt: Date.now(),
  });
}

/** Sólo los datos de cliente: no toca los otros papeles de la ficha. */
export function updateCustomer(
  workspaceId: string,
  customerId: string,
  input: CustomerInput,
): Promise<void> {
  return peopleApi.update(workspaceId, customerId, { ...toDoc(input), updatedAt: Date.now() });
}

export function setCustomerArchived(
  workspaceId: string,
  customerId: string,
  archived: boolean,
): Promise<void> {
  return peopleApi.update(workspaceId, customerId, {
    archivedAt: archived ? Date.now() : null,
    updatedAt: Date.now(),
  });
}
