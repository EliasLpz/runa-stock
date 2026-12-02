import type { PilotableFlagKey, WorkspaceFlagKey } from "@/entities/feature-flags";
import { authedFetch } from "@/shared/api/authed-fetch";

/**
 * Fija (`true`/`false`) o regresa a la global (`null`) banderas de una bodega, y la mete o saca del
 * piloto de las que lo admiten (D-18.1). Sólo super admin.
 */
export async function saveWorkspaceOverrides(
  workspaceId: string,
  overrides: Partial<Record<WorkspaceFlagKey, boolean | null>>,
  pilots?: Partial<Record<PilotableFlagKey, boolean>>,
): Promise<void> {
  await authedFetch(`/api/admin/workspaces/${encodeURIComponent(workspaceId)}/features`, {
    method: "POST",
    body: JSON.stringify({ overrides, ...(pilots ? { pilots } : {}) }),
  });
}
