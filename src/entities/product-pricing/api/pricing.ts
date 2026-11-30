import { collection, deleteDoc, doc, onSnapshot, query, setDoc, where } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import {
  locationPriceId,
  locationPriceSchema,
  MAX_LOCATION_PRICE_CENTS,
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

/** Costos promedio de todo el catálogo (sólo el admin de la principal los puede leer). */
export function subscribeProductCostMap(
  workspaceId: string,
  onChange: (costs: Record<string, number>) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    costsRef(workspaceId),
    (snapshot) => {
      const map: Record<string, number> = {};
      for (const document of snapshot.docs) {
        const cost = parseCost(document.id, document.data());
        if (cost?.avgCostCents != null) map[document.id] = cost.avgCostCents;
      }
      onChange(map);
    },
    onError,
  );
}

function locationPricesRef(workspaceId: string) {
  return collection(firestore, "workspaces", workspaceId, "locationPrices");
}

/** Precios del punto, por producto. */
export function subscribeLocationPrices(
  workspaceId: string,
  locationId: string,
  onChange: (prices: Record<string, number>) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    query(locationPricesRef(workspaceId), where("locationId", "==", locationId)),
    (snapshot) => {
      const map: Record<string, number> = {};
      for (const document of snapshot.docs) {
        const parsed = locationPriceSchema.safeParse(document.data());
        if (parsed.success) map[parsed.data.productId] = parsed.data.priceCents;
      }
      onChange(map);
    },
    onError,
  );
}

/** Fija el precio del punto para un producto; `null` lo quita (vuelve al público). */
export async function setLocationPrice(input: {
  workspaceId: string;
  locationId: string;
  productId: string;
  priceCents: number | null;
  actorUid: string;
  actorName: string | null;
}): Promise<void> {
  const ref = doc(
    locationPricesRef(input.workspaceId),
    locationPriceId(input.locationId, input.productId),
  );
  if (input.priceCents === null) {
    await deleteDoc(ref);
    return;
  }
  if (input.priceCents < 0 || input.priceCents > MAX_LOCATION_PRICE_CENTS) {
    throw new Error("Precio fuera de rango");
  }
  await setDoc(ref, {
    locationId: input.locationId,
    productId: input.productId,
    priceCents: input.priceCents,
    updatedAt: Date.now(),
    updatedBy: input.actorUid,
    updatedByName: input.actorName,
  });
}
