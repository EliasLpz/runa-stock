import { collection, deleteDoc, doc, onSnapshot, query, setDoc, where } from "firebase/firestore";
import { firestore } from "@/shared/api/firebase";
import type { Condition } from "@/entities/inventory/model/schema";
import {
  locationPriceId,
  locationPriceKey,
  locationPriceSchema,
  MAX_LOCATION_PRICE_CENTS,
  MAX_WHOLESALE_QTY,
  MIN_WHOLESALE_QTY,
  type PriceTiers,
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

/**
 * Fija los precios privados de un producto (preferente y mayoreo, Fase 27); `null` quita cada uno.
 * El mayoreo va completo (precio y piezas) o no va.
 */
export async function setPriceTiers(
  workspaceId: string,
  productId: string,
  tiers: PriceTiers,
  actorUid: string,
): Promise<void> {
  const minQty = tiers.wholesaleMinQty;
  const wholesale = tiers.wholesaleCents !== null && minQty !== null;
  if (wholesale && (minQty < MIN_WHOLESALE_QTY || minQty > MAX_WHOLESALE_QTY)) {
    throw new Error(`El mayoreo empieza desde ${MIN_WHOLESALE_QTY} piezas`);
  }
  await setDoc(doc(pricingRef(workspaceId), productId), {
    directPriceCents: tiers.preferredCents,
    wholesalePriceCents: wholesale ? tiers.wholesaleCents : null,
    wholesaleMinQty: wholesale ? tiers.wholesaleMinQty : null,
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

/** Precios del punto, por `locationPriceKey` (producto, o producto y condición). */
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
        if (parsed.success) {
          map[locationPriceKey(parsed.data.productId, parsed.data.condition)] =
            parsed.data.priceCents;
        }
      }
      onChange(map);
    },
    onError,
  );
}

/** Fija el precio del punto para un producto en una condición; `null` lo quita. */
export async function setLocationPrice(input: {
  workspaceId: string;
  locationId: string;
  productId: string;
  condition?: Condition;
  priceCents: number | null;
  actorUid: string;
  actorName: string | null;
}): Promise<void> {
  const ref = doc(
    locationPricesRef(input.workspaceId),
    locationPriceId(input.locationId, input.productId, input.condition),
  );
  if (input.priceCents === null) {
    await deleteDoc(ref);
    return;
  }
  if (input.priceCents < 0 || input.priceCents > MAX_LOCATION_PRICE_CENTS) {
    throw new Error("Precio fuera de rango");
  }
  const condition = input.condition ?? "good";
  await setDoc(ref, {
    locationId: input.locationId,
    productId: input.productId,
    // La buena no lleva el campo: así su documento sigue siendo el de siempre.
    ...(condition === "good" ? {} : { condition }),
    priceCents: input.priceCents,
    updatedAt: Date.now(),
    updatedBy: input.actorUid,
    updatedByName: input.actorName,
  });
}
