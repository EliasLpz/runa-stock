"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeStockAlertSettings } from "../api/stock-alerts";
import type { StockAlertSettings } from "../model/low-stock";

const EMPTY: StockAlertSettings = { minimums: {} };

/** Mínimos de la ubicación. `null` = no abrir el listener. */
export function useStockAlertSettings(workspaceId: string | null, locationId: string | null) {
  const { data, isLoading } = useSubscription(
    workspaceId && locationId ? `workspaces/${workspaceId}/stockAlertSettings/${locationId}` : null,
    (onChange, onError) =>
      subscribeStockAlertSettings(workspaceId ?? "", locationId ?? "", onChange, onError),
    EMPTY,
    "useStockAlertSettings",
  );
  return { settings: data, isLoading };
}
