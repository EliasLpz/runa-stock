import { useCurrentWorkspaceStore } from "../model/current-workspace-store";

/** Sólo dentro del árbol protegido por `WorkspaceGate`, que resuelve la bodega de la URL. */
export function useCurrentWorkspaceId(): string {
  const workspaceId = useCurrentWorkspaceStore((state) => state.workspaceId);
  if (!workspaceId) {
    throw new Error(
      "useCurrentWorkspaceId debe usarse dentro de un árbol protegido por WorkspaceGate.",
    );
  }
  return workspaceId;
}

/** Slug de la bodega actual (primer segmento de la URL del panel). */
export function useCurrentWorkspaceSlug(): string {
  const slug = useCurrentWorkspaceStore((state) => state.slug);
  if (!slug) {
    throw new Error(
      "useCurrentWorkspaceSlug debe usarse dentro de un árbol protegido por WorkspaceGate.",
    );
  }
  return slug;
}
