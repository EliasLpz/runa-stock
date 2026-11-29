import type { WorkspaceFlagKey } from "@/entities/feature-flags";
import { authedFetch } from "@/shared/api/authed-fetch";

/** Fija (`true`/`false`) o regresa a la global (`null`) banderas de una bodega. Sólo super admin. */
export async function saveWorkspaceOverrides(
  workspaceId: string,
  overrides: Partial<Record<WorkspaceFlagKey, boolean | null>>,
): Promise<void> {
  await authedFetch(`/api/admin/workspaces/${encodeURIComponent(workspaceId)}/features`, {
    method: "POST",
    body: JSON.stringify({ overrides }),
  });
}
