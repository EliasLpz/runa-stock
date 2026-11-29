import { authedFetch } from "@/shared/api/authed-fetch";
import type { ProfitabilityReport } from "../model/schema";

/** Pide el reporte al servidor (sólo el admin de la principal). */
export function fetchProfitability(workspaceId: string): Promise<ProfitabilityReport> {
  return authedFetch<ProfitabilityReport>("/api/reports/profitability", {
    method: "POST",
    body: JSON.stringify({ workspaceId }),
  });
}
