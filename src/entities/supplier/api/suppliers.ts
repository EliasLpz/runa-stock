import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import { toNullableText } from "@/shared/lib/text";
import { supplierSchema, type Supplier, type SupplierInput } from "../model/schema";

const api = createWorkspaceSubcollectionApi<Record<string, unknown>>("suppliers");

export function parseSupplier(id: string, data: Record<string, unknown>): Supplier | null {
  const parsed = supplierSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

/** Proveedores de la bodega (los lee quien trabaja en la bodega principal). */
export function subscribeSuppliers(
  workspaceId: string,
  onChange: (suppliers: Supplier[]) => void,
  onError: (error: Error) => void,
): () => void {
  return api.subscribe(
    workspaceId,
    (items) =>
      onChange(
        items
          .map(({ id, ...data }) => parseSupplier(id, data))
          .filter((supplier): supplier is Supplier => supplier !== null)
          .sort((a, b) => a.name.localeCompare(b.name, "es")),
      ),
    onError,
  );
}

function toDoc(input: SupplierInput) {
  return {
    name: input.name.trim(),
    type: input.type,
    contact: toNullableText(input.contact),
    phone: toNullableText(input.phone),
    email: toNullableText(input.email)?.toLowerCase() ?? null,
    address: toNullableText(input.address),
    notes: toNullableText(input.notes),
  };
}

export function createSupplier(workspaceId: string, input: SupplierInput): Promise<string> {
  return api.create(workspaceId, { ...toDoc(input), archivedAt: null });
}

export function updateSupplier(
  workspaceId: string,
  supplierId: string,
  input: SupplierInput,
): Promise<void> {
  return api.update(workspaceId, supplierId, { ...toDoc(input), updatedAt: Date.now() });
}

export function setSupplierArchived(
  workspaceId: string,
  supplierId: string,
  archived: boolean,
): Promise<void> {
  return api.update(workspaceId, supplierId, {
    archivedAt: archived ? Date.now() : null,
    updatedAt: Date.now(),
  });
}
