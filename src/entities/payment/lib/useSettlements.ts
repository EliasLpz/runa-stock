"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribeSettlementRun, subscribeSettlements } from "../api/settlements";
import type { PaymentSettlement, SettlementRun } from "../model/settlement";

/** El último reporte pedido en la ubicación. `null` = no abrir el listener (no es su admin). */
export function useSettlementRun(workspaceId: string | null, locationId: string | null) {
  const key =
    workspaceId && locationId
      ? `workspaces/${workspaceId}/paymentSettlementRuns/${locationId}`
      : null;
  const { data, isLoading, error } = useSubscription<SettlementRun | null>(
    key,
    (onChange, onError) =>
      subscribeSettlementRun(workspaceId ?? "", locationId ?? "", onChange, onError),
    null,
    "useSettlementRun",
  );
  return { run: data, isLoading, error };
}

/** Los renglones del periodo del reporte (se reabre si cambia el periodo). */
export function useSettlements(
  workspaceId: string | null,
  locationId: string | null,
  range: { beginDate: number; endDate: number } | null,
) {
  const key =
    workspaceId && locationId && range
      ? `workspaces/${workspaceId}/paymentSettlements?${locationId}:${range.beginDate}-${range.endDate}`
      : null;
  const { data, isLoading, error } = useSubscription<PaymentSettlement[]>(
    key,
    (onChange, onError) =>
      subscribeSettlements(
        workspaceId ?? "",
        locationId ?? "",
        range ?? { beginDate: 0, endDate: 0 },
        onChange,
        onError,
      ),
    [],
    "useSettlements",
  );
  return { settlements: data, isLoading, error };
}
