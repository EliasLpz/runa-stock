import type { WorkspaceStatusAction } from "@/entities/workspace";
import { authedFetch } from "@/shared/api/authed-fetch";

/** Cambia el estado de una bodega por la ruta de servidor (el cliente no puede, por reglas). */
export async function changeWorkspaceStatus(
  workspaceId: string,
  action: WorkspaceStatusAction,
  reason?: string,
): Promise<void> {
  await authedFetch(`/api/admin/workspaces/${encodeURIComponent(workspaceId)}/status`, {
    method: "POST",
    body: JSON.stringify({ action, reason }),
  });
}

export type UserStatusAction = "suspend" | "reactivate";

export async function changeUserStatus(
  uid: string,
  action: UserStatusAction,
  reason?: string,
): Promise<void> {
  await authedFetch(`/api/admin/users/${encodeURIComponent(uid)}/status`, {
    method: "POST",
    body: JSON.stringify({ action, reason }),
  });
}
