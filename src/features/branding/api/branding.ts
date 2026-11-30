import type { WorkspaceLabels, WorkspaceTheme } from "@/entities/workspace";
import { authedFetch } from "@/shared/api/authed-fetch";
import { deleteWorkspaceImage, uploadWorkspaceImage } from "@/shared/api/storage";

/** Sube el logo a `workspaces/{wid}/branding/` (`storage.rules`: admin de la principal). */
export function uploadBrandLogo(workspaceId: string, file: File): Promise<string> {
  return uploadWorkspaceImage(workspaceId, "branding", file);
}

/** El logo anterior se borra después de guardar, nunca antes (best-effort). */
export function deleteBrandLogo(url: string): Promise<void> {
  return deleteWorkspaceImage(url);
}

export function saveBrand(workspaceId: string, theme: WorkspaceTheme, labels: WorkspaceLabels) {
  return authedFetch<{ ok: true }>("/api/workspace/theme", {
    method: "POST",
    body: JSON.stringify({ workspaceId, theme, labels }),
  });
}
