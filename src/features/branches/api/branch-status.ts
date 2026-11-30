import type { BranchStatusAction } from "@/entities/branch";
import { authedFetch } from "@/shared/api/authed-fetch";

/** Suspender, archivar o reactivar un punto (por servidor: copia el corte a los miembros). */
export async function changeBranchStatus(
  workspaceId: string,
  branchId: string,
  action: BranchStatusAction,
): Promise<void> {
  await authedFetch(`/api/workspace/branches/${encodeURIComponent(branchId)}/status`, {
    method: "POST",
    body: JSON.stringify({ workspaceId, action }),
  });
}
