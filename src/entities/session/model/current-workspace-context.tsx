"use client";

import { createContext, useContext } from "react";

/**
 * Bodega que se está viendo. En Runa Stock la decide la URL (`/{slug}/…`): el `WorkspaceGate`
 * resuelve el slug a su `workspaceId` y lo provee aquí. Ninguna pantalla deriva la bodega de otra
 * cosa (en Runa Forge, derivarla de la sesión llevó a leer el taller equivocado, FIX-1500).
 *
 * Es contexto y no un store global a propósito: con `cacheComponents`, Next conserva el panel
 * oculto en un `<Activity>` al salir a `/guia`. Ocultarlo corre la limpieza de los efectos, y un
 * store global que el gate vaciaba en esa limpieza dejaba al árbol oculto leyendo `null`; al volver
 * con "atrás", `AppLayout` se pintaba antes de que el gate lo volviera a publicar y reventaba. El
 * contexto viaja con el árbol: oculto o visible, cada panel ve la bodega de su propia URL.
 */
export type CurrentWorkspace = { workspaceId: string; slug: string };

export const CurrentWorkspaceContext = createContext<CurrentWorkspace | null>(null);

export function useOptionalCurrentWorkspace(): CurrentWorkspace | null {
  return useContext(CurrentWorkspaceContext);
}
