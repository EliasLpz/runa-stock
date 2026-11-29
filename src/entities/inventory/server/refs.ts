import "server-only";
import { randomUUID } from "node:crypto";
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";

export type Data = Record<string, unknown>;

export function shortId(): string {
  return randomUUID().replace(/-/g, "").slice(0, 20);
}

/** Referencias del inventario de una bodega (todo dentro de `workspaces/{wid}`). */
export function inventoryRefs(db: Firestore, workspaceId: string) {
  const root = db.collection("workspaces").doc(workspaceId);
  return {
    product: (id: string) => root.collection("products").doc(id),
    productCost: (id: string) => root.collection("productCosts").doc(id),
    supplier: (id: string) => root.collection("suppliers").doc(id),
    branch: (id: string) => root.collection("branches").doc(id),
    stock: (id: string) => root.collection("stock").doc(id),
    unit: (id: string) => root.collection("units").doc(id),
    unitCost: (id: string) => root.collection("unitCosts").doc(id),
    layer: (id: string) => root.collection("stockCostLayers").doc(id),
    layers: () => root.collection("stockCostLayers"),
    repair: (id: string) => root.collection("repairs").doc(id),
    repairView: (id: string) => root.collection("repairViews").doc(id),
    repairCounter: () => root.collection("counters").doc("repairs"),
    newMovement: () => root.collection("stockMovements").doc(shortId()),
    movementCost: (id: string) => root.collection("movementCosts").doc(id),
  };
}

export type InventoryRefs = ReturnType<typeof inventoryRefs>;

/** Lee varios documentos dentro de la transacción (antes de cualquier escritura). */
export async function readMany(
  transaction: Transaction,
  ids: Iterable<string>,
  ref: (id: string) => DocumentReference,
): Promise<Map<string, Data | null>> {
  const result = new Map<string, Data | null>();
  for (const id of new Set(ids)) {
    const snapshot = await transaction.get(ref(id));
    result.set(id, snapshot.exists ? (snapshot.data() ?? {}) : null);
  }
  return result;
}

export function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
