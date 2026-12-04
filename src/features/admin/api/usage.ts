import { authedFetch } from "@/shared/api/authed-fetch";
import type { WorkspaceUsage } from "../model/usage";

/** Actividad y uso estimado de todas las bodegas (sólo super admin). */
export async function fetchWorkspacesUsage(): Promise<WorkspaceUsage[]> {
  const result = await authedFetch<{ workspaces: WorkspaceUsage[] }>("/api/admin/workspace-usage", {
    method: "GET",
  });
  return result.workspaces;
}
