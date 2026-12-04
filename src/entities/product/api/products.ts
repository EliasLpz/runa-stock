import { collection, doc, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import { createWorkspaceSubcollectionApi } from "@/shared/api/firestore";
import { parsePesosInput } from "@/shared/lib/money";
import { toNullableText } from "@/shared/lib/text";
import { productSchema, type Product, type ProductInput } from "../model/schema";

const api = createWorkspaceSubcollectionApi<Record<string, unknown>>("products");

export function parseProduct(
  id: string,
  data: Record<string, unknown> | undefined,
): Product | null {
  if (!data) return null;
  const parsed = productSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

/** Catálogo completo de la bodega (lo lee toda la gente activa de la bodega, D-3.1). */
export function subscribeProducts(
  workspaceId: string,
  onChange: (products: Product[]) => void,
  onError: (error: Error) => void,
): () => void {
  return api.subscribe(
    workspaceId,
    (items) =>
      onChange(
        items
          .map(({ id, ...data }) => parseProduct(id, data))
          .filter((product): product is Product => product !== null)
          .sort((a, b) => a.name.localeCompare(b.name, "es")),
      ),
    onError,
  );
}

export function subscribeProduct(
  workspaceId: string,
  productId: string,
  onChange: (product: Product | null) => void,
  onError: (error: Error) => void,
): () => void {
  return api.subscribeDoc(
    workspaceId,
    productId,
    (item) => {
      if (!item) return onChange(null);
      const { id, ...data } = item;
      onChange(parseProduct(id, data));
    },
    onError,
  );
}

/** Id nuevo antes de guardar: las fotos se suben a `products/{id}/` y luego se crea el documento
 * con sus URLs, en un solo alta. */
export function newProductId(workspaceId: string): string {
  return doc(collection(firestore, "workspaces", workspaceId, "products")).id;
}

type ProductFields = Omit<
  ProductInput,
  "publicPrice" | "directPrice" | "wholesalePrice" | "wholesaleMinQty" | "barcodes"
> & {
  publicPriceCents: number | null;
};

export function productFieldsFromInput(input: ProductInput): ProductFields {
  const publicPriceCents = parsePesosInput(input.publicPrice);
  return {
    name: input.name,
    brand: input.brand,
    model: input.model,
    category: input.category,
    supplierId: input.supplierId,
    serialized: input.serialized,
    notes: input.notes,
    onlineVisible: input.onlineVisible,
    publicPriceCents: Number.isNaN(publicPriceCents) ? null : publicPriceCents,
  };
}

function toDoc(fields: ProductFields, images: string[]) {
  return {
    name: fields.name.trim(),
    brand: toNullableText(fields.brand),
    model: toNullableText(fields.model),
    category: toNullableText(fields.category),
    supplierId: toNullableText(fields.supplierId),
    publicPriceCents: fields.publicPriceCents,
    serialized: fields.serialized,
    notes: toNullableText(fields.notes),
    onlineVisible: fields.onlineVisible,
    images,
  };
}

/** Alta. `barcodes` nace vacío: los códigos se asignan por servidor (unicidad, D-3.3). */
export async function createProduct(
  workspaceId: string,
  productId: string,
  fields: ProductFields,
  images: string[],
  actorUid: string,
): Promise<void> {
  await setDoc(doc(api.getCollectionRef(workspaceId), productId), {
    ...toDoc(fields, images),
    barcodes: [],
    createdAt: Date.now(),
    createdBy: actorUid,
    updatedAt: null,
    archivedAt: null,
  });
}

export async function updateProduct(
  workspaceId: string,
  productId: string,
  fields: ProductFields,
  images: string[],
): Promise<void> {
  await updateDoc(doc(api.getCollectionRef(workspaceId), productId), {
    ...toDoc(fields, images),
    updatedAt: Date.now(),
  });
}

/** D-3.6: archivar, no borrar. Un producto archivado conserva sus códigos (para reactivarlo). */
export async function setProductArchived(
  workspaceId: string,
  productId: string,
  archived: boolean,
): Promise<void> {
  await updateDoc(doc(api.getCollectionRef(workspaceId), productId), {
    archivedAt: archived ? Date.now() : null,
    updatedAt: Date.now(),
  });
}

/**
 * Prende o apaga "Se vende en línea" de varios productos a la vez (Ajustes 2). `updatedAt` es lo
 * que hace que cada tienda rehaga esos productos la próxima vez que alguien la abra (D-12.6).
 */
export async function setProductsOnlineVisible(
  workspaceId: string,
  productIds: string[],
  visible: boolean,
): Promise<void> {
  const now = Date.now();
  for (let start = 0; start < productIds.length; start += 400) {
    const batch = writeBatch(firestore);
    for (const productId of productIds.slice(start, start + 400)) {
      batch.update(doc(api.getCollectionRef(workspaceId), productId), {
        onlineVisible: visible,
        updatedAt: now,
      });
    }
    await batch.commit();
  }
}
