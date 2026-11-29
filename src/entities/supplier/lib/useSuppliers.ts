"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeSuppliers } from "../api/suppliers";
import type { Supplier } from "../model/schema";

const EMPTY: Supplier[] = [];

/** Proveedores. `null` cuando la cuenta no los puede leer (sin acceso a la bodega principal). */
export function useSuppliers(workspaceId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/people?supplier` : null,
    (onChange, onError) => subscribeSuppliers(workspaceId ?? "", onChange, onError),
    EMPTY,
    "useSuppliers",
  );
  return { suppliers: data, isLoading, error };
}
