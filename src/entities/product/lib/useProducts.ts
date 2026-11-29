"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeProduct, subscribeProducts } from "../api/products";
import type { Product } from "../model/schema";

const EMPTY: Product[] = [];

export function useProducts(workspaceId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/products` : null,
    (onChange, onError) => subscribeProducts(workspaceId ?? "", onChange, onError),
    EMPTY,
    "useProducts",
  );
  return { products: data, isLoading, error };
}

export function useProduct(workspaceId: string | null, productId: string | null) {
  const { data, isLoading, error } = useSubscription<Product | null>(
    workspaceId && productId ? `workspaces/${workspaceId}/products/${productId}` : null,
    (onChange, onError) => subscribeProduct(workspaceId ?? "", productId ?? "", onChange, onError),
    null,
    "useProduct",
  );
  return { product: data, isLoading, error };
}
