"use client";

import { resolveFeatureFlags, useFeatureFlags } from "@/entities/feature-flags";
import { useWorkspace } from "./useWorkspace";

/** Banderas efectivas en una bodega (D-15.1 y D-18.1): lo que apagó y sus pilotos encima de las
 * globales. */
export function useWorkspaceFeatureFlags(workspaceId: string | null) {
  const { flags, isLoading } = useFeatureFlags();
  const { workspace } = useWorkspace(workspaceId);
  return { flags: resolveFeatureFlags(flags, workspace), isLoading };
}
