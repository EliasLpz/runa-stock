import { useOptionalCurrentWorkspace } from "../model/current-workspace-context";

const OUTSIDE_GATE = "debe usarse dentro de un árbol protegido por WorkspaceGate.";

/** Sólo dentro del árbol protegido por `WorkspaceGate`, que resuelve la bodega de la URL. */
export function useCurrentWorkspaceId(): string {
  const current = useOptionalCurrentWorkspace();
  if (!current) throw new Error(`useCurrentWorkspaceId ${OUTSIDE_GATE}`);
  return current.workspaceId;
}

/** Slug de la bodega actual (primer segmento de la URL del panel). */
export function useCurrentWorkspaceSlug(): string {
  const current = useOptionalCurrentWorkspace();
  if (!current) throw new Error(`useCurrentWorkspaceSlug ${OUTSIDE_GATE}`);
  return current.slug;
}
