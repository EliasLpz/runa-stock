import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import {
  productCostSchema,
  productPricingSchema,
  type ProductCost,
  type ProductPricing,
} from "../model/schema";

function pricingRef(workspaceId: string) {
  return collection(firestore, "workspaces", workspaceId, "productPricing");
}

function costsRef(workspaceId: string) {
  return collection(firestore, "workspaces", workspaceId, "productCosts");
}

function parsePricing(id: string, data: Record<string, unknown> | undefined) {
  if (!data) return null;
  const parsed = productPricingSchema.safeParse({ ...data, productId: id });
  return parsed.success ? parsed.data : null;
}

function parseCost(id: string, data: Record<string, unknown> | undefined) {
  if (!data) return null;
  const parsed = productCostSchema.safeParse({ ...data, productId: id });
  return parsed.success ? parsed.data : null;
}

/** Todos los precios directos, por producto (tabla del catálogo para admin/ventas de `main`). */
export function subscribePricingMap(
  workspaceId: string,
  onChange: (pricing: Record<string, ProductPricing>) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    pricingRef(workspaceId),
    (snapshot) => {
      const map: Record<string, ProductPricing> = {};
      for (const document of snapshot.docs) {
        const pricing = parsePricing(document.id, document.data());
        if (pricing) map[document.id] = pricing;
      }
      onChange(map);
    },
    onError,
  );
}

export function subscribeProductCost(
  workspaceId: string,
  productId: string,
  onChange: (cost: ProductCost | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(costsRef(workspaceId), productId),
    (snapshot) => onChange(parseCost(snapshot.id, snapshot.data())),
    onError,
  );
}

/** Fija (o borra con `null`) el precio de venta directa de un producto. */
export async function setDirectPrice(
  workspaceId: string,
  productId: string,
  directPriceCents: number | null,
  actorUid: string,
): Promise<void> {
  await setDoc(doc(pricingRef(workspaceId), productId), {
    directPriceCents,
    updatedAt: Date.now(),
    updatedBy: actorUid,
  });
}
