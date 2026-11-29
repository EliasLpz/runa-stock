import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import {
  MAX_BARCODES_PER_PRODUCT,
  normalizeBarcode,
  parseProductData,
} from "./model/server-schema";

/** Punto de entrada **sólo de servidor** (FIX-2018). */
export { normalizeBarcode } from "./model/schema";

/**
 * Índice de códigos por bodega (D-3.3): `workspaces/{wid}/barcodeIndex/{code}` → `{ productId }`.
 * Vive dentro de la bodega (no en la raíz) para que el aislamiento por tenant sea el mismo que el
 * del resto de sus datos; `firestore.rules` lo deja cerrado: sólo lo escribe y lee el servidor.
 */
function indexRef(db: Firestore, workspaceId: string, code: string) {
  return db.collection("workspaces").doc(workspaceId).collection("barcodeIndex").doc(code);
}

function productRef(db: Firestore, workspaceId: string, productId: string) {
  return db.collection("workspaces").doc(workspaceId).collection("products").doc(productId);
}

export type BarcodeResult =
  | { ok: true; barcodes: string[]; changed: boolean }
  | { ok: false; reason: "invalid-code" | "product-not-found" | "archived" | "too-many" }
  | { ok: false; reason: "taken"; productId: string; productName: string };

/**
 * Asigna (`assign`) o libera (`release`) un código en una transacción: el índice y el arreglo
 * `products.barcodes` cambian juntos o no cambia ninguno. Asignar un código que ya es del mismo
 * producto no hace nada; uno de otro producto se rechaza con quién lo tiene.
 */
export async function changeBarcode(
  db: Firestore,
  input: {
    workspaceId: string;
    productId: string;
    code: string;
    action: "assign" | "release";
    actorUid: string;
  },
): Promise<BarcodeResult> {
  const code = normalizeBarcode(input.code);
  if (!code) return { ok: false, reason: "invalid-code" };
  const products = productRef(db, input.workspaceId, input.productId);
  const index = indexRef(db, input.workspaceId, code);

  return db.runTransaction(async (transaction) => {
    const productSnapshot = await transaction.get(products);
    const indexSnapshot = await transaction.get(index);
    if (!productSnapshot.exists) return { ok: false, reason: "product-not-found" } as const;
    const data = productSnapshot.data() ?? {};
    const current = Array.isArray(data.barcodes) ? (data.barcodes as string[]) : [];
    const owner = indexSnapshot.exists ? String(indexSnapshot.data()?.productId ?? "") : null;

    if (input.action === "release") {
      const next = current.filter((existing) => existing !== code);
      const changed = next.length !== current.length;
      if (changed) transaction.update(products, { barcodes: next, updatedAt: Date.now() });
      // El índice sólo se borra si apunta a este producto: liberar no le quita el código a otro.
      if (owner === input.productId) transaction.delete(index);
      return { ok: true, barcodes: next, changed: changed || owner === input.productId } as const;
    }

    if (data.archivedAt) return { ok: false, reason: "archived" } as const;
    if (owner && owner !== input.productId) {
      const other = await transaction.get(productRef(db, input.workspaceId, owner));
      const parsed = parseProductData(other.data());
      // Índice huérfano (el producto ya no existe o no lo trae): se reclama para este.
      if (parsed && parsed.barcodes.includes(code)) {
        return { ok: false, reason: "taken", productId: owner, productName: parsed.name } as const;
      }
    }
    if (current.includes(code) && owner === input.productId) {
      return { ok: true, barcodes: current, changed: false } as const;
    }
    if (!current.includes(code) && current.length >= MAX_BARCODES_PER_PRODUCT) {
      return { ok: false, reason: "too-many" } as const;
    }
    const next = current.includes(code) ? current : [...current, code];
    transaction.set(
      index,
      { productId: input.productId, code, assignedAt: Date.now(), assignedBy: input.actorUid },
      { merge: true },
    );
    transaction.update(products, { barcodes: next, updatedAt: Date.now() });
    return { ok: true, barcodes: next, changed: true } as const;
  });
}

export type LookupResult = {
  productId: string;
  product: NonNullable<ReturnType<typeof parseProductData>>;
} | null;

/** Producto por código, vía el índice (lo usa el escáner de recepción y venta). */
export async function lookupBarcode(
  db: Firestore,
  workspaceId: string,
  rawCode: string,
): Promise<LookupResult> {
  const code = normalizeBarcode(rawCode);
  if (!code) return null;
  const indexSnapshot = await indexRef(db, workspaceId, code).get();
  if (!indexSnapshot.exists) return null;
  const productId = String(indexSnapshot.data()?.productId ?? "");
  if (!productId) return null;
  const snapshot = await productRef(db, workspaceId, productId).get();
  const product = parseProductData(snapshot.data());
  if (!product || !product.barcodes.includes(code)) return null;
  return { productId, product };
}
