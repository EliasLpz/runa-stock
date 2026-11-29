"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeCustomers } from "../api/customers";
import type { Customer } from "../model/schema";

const EMPTY: Customer[] = [];

/**
 * Clientes. `scope`: `{ locationId }` para una ubicación, `{ all: true }` para el admin de la
 * principal, o `null` para no leer nada.
 */
export function useCustomers(
  workspaceId: string | null,
  scope: { locationId: string } | { all: true } | null,
) {
  const locationId = scope && "locationId" in scope ? scope.locationId : null;
  const key =
    workspaceId && scope ? `workspaces/${workspaceId}/people?customer:${locationId ?? "*"}` : null;
  const { data, isLoading, error } = useSubscription(
    key,
    (onChange, onError) => subscribeCustomers(workspaceId ?? "", locationId, onChange, onError),
    EMPTY,
    "useCustomers",
  );
  return { customers: data, isLoading, error };
}
