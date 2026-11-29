"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import {
  subscribeLiveUnits,
  subscribeMovements,
  subscribeRepairs,
  subscribeStock,
  subscribeUnit,
  subscribeUnitCost,
  subscribeUnitsAt,
  type UnitCost,
} from "../api/inventory";
import type { Repair } from "../model/repair";
import type { StockEntry, StockMovement, Unit } from "../model/schema";

const NO_STOCK: StockEntry[] = [];
const NO_UNITS: Unit[] = [];
const NO_MOVEMENTS: StockMovement[] = [];
const NO_REPAIRS: Repair[] = [];

/** Existencias. `locationId === null` = todas (sólo la principal puede). `wid` null = no leer. */
export function useStock(workspaceId: string | null, locationId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/stock?loc=${locationId ?? "*"}` : null,
    (onChange, onError) => subscribeStock(workspaceId ?? "", locationId, onChange, onError),
    NO_STOCK,
    "useStock",
  );
  return { stock: data, isLoading, error };
}

export function useLiveUnits(workspaceId: string | null) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/units?live` : null,
    (onChange, onError) => subscribeLiveUnits(workspaceId ?? "", onChange, onError),
    NO_UNITS,
    "useLiveUnits",
  );
  return { units: data, isLoading, error };
}

export function useUnitsAt(workspaceId: string | null, locationId: string) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/units?at=${locationId}` : null,
    (onChange, onError) => subscribeUnitsAt(workspaceId ?? "", locationId, onChange, onError),
    NO_UNITS,
    "useUnitsAt",
  );
  return { units: data, isLoading, error };
}

export function useUnit(workspaceId: string | null, unitId: string) {
  const { data, isLoading, error } = useSubscription<Unit | null>(
    workspaceId ? `workspaces/${workspaceId}/units/${unitId}` : null,
    (onChange, onError) => subscribeUnit(workspaceId ?? "", unitId, onChange, onError),
    null,
    "useUnit",
  );
  return { unit: data, isLoading, error };
}

/** Costo de la unidad; `null` en `workspaceId` para quien no ve costos. */
export function useUnitCost(workspaceId: string | null, unitId: string) {
  const { data } = useSubscription<UnitCost | null>(
    workspaceId ? `workspaces/${workspaceId}/unitCosts/${unitId}` : null,
    (onChange, onError) => subscribeUnitCost(workspaceId ?? "", unitId, onChange, onError),
    null,
    "useUnitCost",
  );
  return data;
}

export function useMovements(
  workspaceId: string | null,
  filter: { productId: string } | { unitId: string } | null,
) {
  const filterKey = filter
    ? "productId" in filter
      ? `p=${filter.productId}`
      : `u=${filter.unitId}`
    : "";
  const { data, isLoading, error } = useSubscription(
    workspaceId && filter ? `workspaces/${workspaceId}/stockMovements?${filterKey}` : null,
    (onChange, onError) =>
      filter ? subscribeMovements(workspaceId ?? "", filter, onChange, onError) : () => undefined,
    NO_MOVEMENTS,
    "useMovements",
  );
  return { movements: data, isLoading, error };
}

export function useRepairs(workspaceId: string | null, full: boolean) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/repairs?full=${full}` : null,
    (onChange, onError) => subscribeRepairs(workspaceId ?? "", full, onChange, onError),
    NO_REPAIRS,
    "useRepairs",
  );
  return { repairs: data, isLoading, error };
}
