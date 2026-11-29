import { where } from "firebase/firestore";
import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import { toNullableText } from "@/shared/lib/text";
import { customerSchema, type Customer, type CustomerInput } from "../model/schema";

const api = createWorkspaceSubcollectionApi<Record<string, unknown>>("customers");

export function parseCustomer(id: string, data: Record<string, unknown>): Customer | null {
  const parsed = customerSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

/**
 * Clientes de una ubicación, o de todas con `locationId === null` (sólo el admin de la bodega
 * principal; las reglas rechazan la consulta sin filtro a cualquier otro rol).
 */
export function subscribeCustomers(
  workspaceId: string,
  locationId: string | null,
  onChange: (customers: Customer[]) => void,
  onError: (error: Error) => void,
): () => void {
  const constraints = locationId ? [where("locationId", "==", locationId)] : [];
  return api.subscribe(
    workspaceId,
    (items) =>
      onChange(
        items
          .map(({ id, ...data }) => parseCustomer(id, data))
          .filter((customer): customer is Customer => customer !== null)
          .sort((a, b) => a.name.localeCompare(b.name, "es")),
      ),
    onError,
    ...constraints,
  );
}

function toDoc(input: CustomerInput) {
  return {
    name: input.name.trim(),
    phone: toNullableText(input.phone),
    email: toNullableText(input.email)?.toLowerCase() ?? null,
    address: toNullableText(input.address),
    discountPct: input.discountPct.trim() === "" ? null : Number(input.discountPct),
    discountReason: input.discountPct.trim() === "" ? null : toNullableText(input.discountReason),
    notes: toNullableText(input.notes),
  };
}

export function createCustomer(
  workspaceId: string,
  locationId: string,
  input: CustomerInput,
  actorUid: string,
): Promise<string> {
  return api.create(workspaceId, {
    ...toDoc(input),
    locationId,
    createdBy: actorUid,
    archivedAt: null,
  });
}

export function updateCustomer(
  workspaceId: string,
  customerId: string,
  input: CustomerInput,
): Promise<void> {
  return api.update(workspaceId, customerId, { ...toDoc(input), updatedAt: Date.now() });
}

export function setCustomerArchived(
  workspaceId: string,
  customerId: string,
  archived: boolean,
): Promise<void> {
  return api.update(workspaceId, customerId, {
    archivedAt: archived ? Date.now() : null,
    updatedAt: Date.now(),
  });
}
