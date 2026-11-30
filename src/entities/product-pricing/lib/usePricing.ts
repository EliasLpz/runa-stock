"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import {
  subscribeLocationPrices,
  subscribePricingMap,
  subscribeProductCost,
  subscribeProductCostMap,
} from "../api/pricing";
import type { ProductCost, ProductPricing } from "../model/schema";

const EMPTY: Record<string, ProductPricing> = {};

/** Precios directos. Pasa `null` si el rol no los puede leer (las reglas lo rechazarían). */
export function usePricingMap(workspaceId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/productPricing` : null,
    (onChange, onError) => subscribePricingMap(workspaceId ?? "", onChange, onError),
    EMPTY,
    "usePricingMap",
  );
  return { pricing: data, isLoading, error };
}

/** Costo promedio de un producto. `null` si el rol no lo puede leer. */
export function useProductCost(workspaceId: string | null, productId: string | null) {
  const { data, isLoading } = useSubscription<ProductCost | null>(
    workspaceId && productId ? `workspaces/${workspaceId}/productCosts/${productId}` : null,
    (onChange, onError) =>
      subscribeProductCost(workspaceId ?? "", productId ?? "", onChange, onError),
    null,
    "useProductCost",
  );
  return { cost: data, isLoading };
}

const NO_PRICES: Record<string, number> = {};

/** Costo promedio por producto. Pasa `null` si el rol no lo puede leer (sólo admin de `main`). */
export function useProductCostMap(workspaceId: string | null) {
  const { data } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/productCosts` : null,
    (onChange, onError) => subscribeProductCostMap(workspaceId ?? "", onChange, onError),
    NO_PRICES,
    "useProductCostMap",
  );
  return { costs: data };
}

/** Precio de venta del punto por producto (Ajustes 5). */
export function useLocationPrices(workspaceId: string | null, locationId: string | null) {
  const { data, isLoading } = useSubscription(
    workspaceId && locationId ? `workspaces/${workspaceId}/locationPrices?${locationId}` : null,
    (onChange, onError) =>
      subscribeLocationPrices(workspaceId ?? "", locationId ?? "", onChange, onError),
    NO_PRICES,
    "useLocationPrices",
  );
  return { prices: data, isLoading };
}
