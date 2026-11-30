import { authedFetch } from "@/shared/api/authed-fetch";
import { downloadJson, exportFileName } from "@/shared/lib/download-json";

/** Lo que enseña la confirmación antes de borrar una bodega (`GET /api/admin/workspaces/{wid}`). */
export type WorkspaceRemovalPreview = {
  name: string;
  username: string;
  blocked: string | null;
  deleteAccounts: Array<{ name: string | null; email: string | null }>;
  keepAccounts: Array<{ name: string | null; email: string | null }>;
};

export function fetchWorkspaceRemovalPreview(workspaceId: string) {
  return authedFetch<WorkspaceRemovalPreview>(
    `/api/admin/workspaces/${encodeURIComponent(workspaceId)}`,
  );
}

/** Baja la exportación completa de la bodega (la misma de "Exportar"). */
export async function downloadWorkspaceExport(workspaceId: string, slug: string): Promise<void> {
  const data = await authedFetch(
    `/api/workspace/export?workspaceId=${encodeURIComponent(workspaceId)}`,
  );
  downloadJson(data, exportFileName(slug));
}

export async function deleteWorkspace(workspaceId: string, confirm: string): Promise<void> {
  await authedFetch(`/api/admin/workspaces/${encodeURIComponent(workspaceId)}`, {
    method: "DELETE",
    body: JSON.stringify({ confirm }),
  });
}

/** Baja la exportación de una cuenta: su perfil, dónde trabaja y sus invitaciones. */
export async function downloadAccountExport(uid: string, username: string): Promise<void> {
  const data = await authedFetch(`/api/admin/users/${encodeURIComponent(uid)}/export`);
  downloadJson(data, exportFileName("cuenta", username));
}

export async function deleteAccount(uid: string, confirm: string): Promise<void> {
  await authedFetch(`/api/admin/users/${encodeURIComponent(uid)}`, {
    method: "DELETE",
    body: JSON.stringify({ confirm }),
  });
}
