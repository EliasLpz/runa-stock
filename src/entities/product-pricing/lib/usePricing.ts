"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribePricingMap, subscribeProductCost } from "../api/pricing";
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
