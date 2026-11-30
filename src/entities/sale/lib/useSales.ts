"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import {
  subscribeSale,
  subscribeSaleCost,
  subscribeSaleCosts,
  subscribeSales,
  subscribeSalesForReport,
} from "../api/sales";
import type { Sale, SaleCost } from "../model/schema";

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

const NO_COSTS: SaleCost[] = [];

/** Ventas para reportes (sin tope). `locationId` null = todas (admin de la principal). */
export function useReportSales(
  workspaceId: string | null,
  locationId: string | null,
  sinceMs: number,
) {
  const { data, isLoading } = useSubscription(
    workspaceId
      ? `workspaces/${workspaceId}/sales?report=${locationId ?? "*"}&since=${sinceMs}`
      : null,
    (onChange, onError) =>
      subscribeSalesForReport(workspaceId ?? "", locationId, sinceMs, onChange, onError),
    NONE,
    "useReportSales",
  );
  return { sales: data, isLoading };
}

export function useSaleCosts(workspaceId: string | null, sinceMs: number) {
  const { data } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/saleCosts?since=${sinceMs}` : null,
    (onChange, onError) => subscribeSaleCosts(workspaceId ?? "", sinceMs, onChange, onError),
    NO_COSTS,
    "useSaleCosts",
  );
  return data;
}

/** Costo de una venta; `null` si no se puede ver o aún no existe. */
export function useSaleCost(workspaceId: string | null, saleId: string) {
  const { data } = useSubscription<SaleCost | null>(
    workspaceId ? `workspaces/${workspaceId}/saleCosts/${saleId}` : null,
    (onChange, onError) => subscribeSaleCost(workspaceId ?? "", saleId, onChange, onError),
    null,
    "useSaleCost",
  );
  return data;
}
