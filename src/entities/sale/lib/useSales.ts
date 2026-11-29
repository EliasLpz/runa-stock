"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeSale, subscribeSales } from "../api/sales";
import type { Sale } from "../model/schema";

const NONE: Sale[] = [];

/** Ventas de una ubicación desde `sinceMs`. `workspaceId` o `locationId` null = no leer. */
export function useSales(workspaceId: string | null, locationId: string | null, sinceMs: number) {
  const { data, isLoading, error } = useSubscription(
    workspaceId && locationId
      ? `workspaces/${workspaceId}/sales?loc=${locationId}&since=${sinceMs}`
      : null,
    (onChange, onError) =>
      subscribeSales(workspaceId ?? "", locationId ?? "", sinceMs, onChange, onError),
    NONE,
    "useSales",
  );
  return { sales: data, isLoading, error };
}

export function useSale(workspaceId: string | null, saleId: string) {
  const { data, isLoading, error } = useSubscription<Sale | null>(
    workspaceId ? `workspaces/${workspaceId}/sales/${saleId}` : null,
    (onChange, onError) => subscribeSale(workspaceId ?? "", saleId, onChange, onError),
    null,
    "useSale",
  );
  return { sale: data, isLoading, error };
}
