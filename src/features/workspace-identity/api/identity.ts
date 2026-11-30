import { authedFetch } from "@/shared/api/authed-fetch";

type Identity = { name: string; username: string };

/** El dueño cambia el nombre y el enlace de su bodega (gasta su único cambio). */
export function renameWorkspace(workspaceId: string, identity: Identity) {
  return authedFetch<Identity>("/api/workspace/identity", {
    method: "POST",
    body: JSON.stringify({ workspaceId, ...identity }),
  });
}

/** Super admin: renombra sin gastar el cambio del dueño. */
export function adminRenameWorkspace(workspaceId: string, identity: Identity) {
  return authedFetch<Identity>(
    `/api/admin/workspaces/${encodeURIComponent(workspaceId)}/identity`,
    { method: "POST", body: JSON.stringify(identity) },
  );
}

/** Super admin: le repone al dueño su cambio para que elija él. */
export function adminResetIdentityChanges(workspaceId: string) {
  return authedFetch<{ identityChangeCount: number }>(
    `/api/admin/workspaces/${encodeURIComponent(workspaceId)}/identity`,
    { method: "POST", body: JSON.stringify({ resetChangeCount: true }) },
  );
}
