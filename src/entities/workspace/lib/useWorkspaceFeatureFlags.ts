"use client";

import { resolveFeatureFlags, useFeatureFlags } from "@/entities/feature-flags";
import { useWorkspace } from "./useWorkspace";

/** Banderas efectivas en una bodega (D-15.1 y D-18.1): lo que apagó y sus pilotos encima de las
 * globales. */
export function useWorkspaceFeatureFlags(workspaceId: string | null) {
  const { flags, isLoading } = useFeatureFlags();
  const { workspace, isLoading: workspaceLoading } = useWorkspace(workspaceId);
  // Fase 19: también espera a la bodega. Con sólo la global, un módulo apagado en ESTA bodega
  // asomaba en el menú mientras llegaba su documento.
  return {
    flags: resolveFeatureFlags(flags, workspace),
    isLoading: isLoading || workspaceLoading,
  };
}
