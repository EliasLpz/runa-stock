import { create } from "zustand";

/**
 * Bodega que se está viendo. En Runa Stock la decide la URL (`/{slug}/…`): el `WorkspaceGate`
 * resuelve el slug a su `workspaceId` y lo publica aquí. Ninguna pantalla deriva la bodega de otra
 * cosa (en Runa Forge, derivarla de la sesión llevó a leer el taller equivocado, FIX-1500).
 */
type CurrentWorkspaceState = {
  workspaceId: string | null;
  slug: string | null;
  setCurrentWorkspace: (workspace: { workspaceId: string; slug: string } | null) => void;
};

export const useCurrentWorkspaceStore = create<CurrentWorkspaceState>((set) => ({
  workspaceId: null,
  slug: null,
  setCurrentWorkspace: (workspace) =>
    set({ workspaceId: workspace?.workspaceId ?? null, slug: workspace?.slug ?? null }),
}));
