"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchProfitability } from "../api/profitability";

/** El reporte se pide al abrir la pestaña y se refresca a mano (lee toda la bodega). */
export function useProfitability(workspaceId: string | null) {
  return useQuery({
    queryKey: ["profitability", workspaceId],
    queryFn: () => fetchProfitability(workspaceId ?? ""),
    enabled: Boolean(workspaceId),
    staleTime: 60_000,
  });
}
