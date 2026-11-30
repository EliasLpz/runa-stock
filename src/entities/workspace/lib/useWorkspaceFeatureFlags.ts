"use client";

import { resolveFeatureFlags, useFeatureFlags } from "@/entities/feature-flags";
import { useWorkspace } from "./useWorkspace";

/** Banderas efectivas en una bodega (D-15.1): las suyas encima de las globales. */
export function useWorkspaceFeatureFlags(workspaceId: string | null) {
  const { flags, isLoading } = useFeatureFlags();
  const { workspace } = useWorkspace(workspaceId);
  return { flags: resolveFeatureFlags(flags, workspace?.featureOverrides), isLoading };
}
