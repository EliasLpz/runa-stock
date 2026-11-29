"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeStorefront } from "../api/storefronts";
import type { Storefront } from "../model/schema";

export function useStorefront(workspaceId: string | null, locationId: string | null) {
  const { data, isLoading } = useSubscription<Storefront | null>(
    workspaceId && locationId ? `storefronts/${workspaceId}__${locationId}` : null,
    (onChange, onError) =>
      subscribeStorefront(workspaceId ?? "", locationId ?? "", onChange, onError),
    null,
    "useStorefront",
  );
  return { storefront: data, isLoading };
}
