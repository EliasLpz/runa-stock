"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeCustomerLink, subscribeCustomers } from "../api/customers";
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
    workspaceId && scope ? `workspaces/${workspaceId}/customerLinks?${locationId ?? "*"}` : null;
  const { data, isLoading, error } = useSubscription(
    key,
    (onChange, onError) => subscribeCustomers(workspaceId ?? "", locationId, onChange, onError),
    EMPTY,
    "useCustomers",
  );
  return { customers: data, isLoading, error };
}

/**
 * Un cliente en su ubicación. Quien no puede leer los clientes de ahí (un rol de consulta) recibe
 * `null` y la tarjeta se arma con lo que la venta congeló.
 */
export function useCustomerLink(
  workspaceId: string | null,
  locationId: string,
  personId: string | null,
) {
  const key =
    workspaceId && personId
      ? `workspaces/${workspaceId}/customerLinks/${locationId}__${personId}`
      : null;
  const { data, isLoading } = useSubscription<Customer | null>(
    key,
    (onChange, onError) =>
      subscribeCustomerLink(workspaceId ?? "", locationId, personId ?? "", onChange, onError),
    null,
    "useCustomerLink",
  );
  return { customer: data, isLoading };
}
