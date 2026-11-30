import { where } from "firebase/firestore";
import {
  basePersonDoc,
  NO_ROLES,
  parsePerson,
  peopleApi,
  subscribePeople,
} from "@/entities/person";
import { toNullableText } from "@/shared/lib/text";
import { toSupplier, type Supplier, type SupplierInput } from "../model/schema";

export function parseSupplier(id: string, data: Record<string, unknown>): Supplier | null {
  const person = parsePerson(id, data);
  return person ? toSupplier(person) : null;
}

/** Proveedores y técnicos de la bodega (los lee quien trabaja en la bodega principal). */
export function subscribeSuppliers(
  workspaceId: string,
  onChange: (suppliers: Supplier[]) => void,
  onError: (error: Error) => void,
): () => void {
  return subscribePeople(
    workspaceId,
    [where("supplier", "==", true)],
    (people) =>
      onChange(
        people.map(toSupplier).filter((supplier): supplier is Supplier => supplier !== null),
      ),
    onError,
  );
}

function toDoc(input: SupplierInput) {
  return {
    ...basePersonDoc(input),
    supplierType: input.type,
    contactPerson: toNullableText(input.contact),
  };
}

/** Alta desde Proveedores o al comprar: una ficha nueva que sólo es proveedor. */
export function createSupplier(
  workspaceId: string,
  input: SupplierInput,
  actorUid: string,
): Promise<string> {
  return peopleApi.create(workspaceId, {
    ...NO_ROLES,
    ...toDoc(input),
    supplier: true,
    createdBy: actorUid,
    archivedAt: null,
  });
}

/**
 * Suma el papel de proveedor (o técnico) a una ficha que ya está en el Directorio (sexta tanda).
 * Sólo el admin de la principal (las reglas: `canUpdatePerson`).
 */
export function makeSupplier(
  workspaceId: string,
  personId: string,
  input: SupplierInput,
): Promise<void> {
  return peopleApi.update(workspaceId, personId, {
    ...toDoc(input),
    supplier: true,
    updatedAt: Date.now(),
  });
}

/** Sólo los datos de proveedor: no toca los otros papeles de la ficha. */
export function updateSupplier(
  workspaceId: string,
  supplierId: string,
  input: SupplierInput,
): Promise<void> {
  return peopleApi.update(workspaceId, supplierId, { ...toDoc(input), updatedAt: Date.now() });
}

export function setSupplierArchived(
  workspaceId: string,
  supplierId: string,
  archived: boolean,
): Promise<void> {
  return peopleApi.update(workspaceId, supplierId, {
    archivedAt: archived ? Date.now() : null,
    updatedAt: Date.now(),
  });
}
