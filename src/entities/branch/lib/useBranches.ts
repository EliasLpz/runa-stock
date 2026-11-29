"use client";

import { useEffect, useState } from "react";
import { logger } from "@/shared/lib/logger";
import { subscribeBranch, subscribeBranches } from "../api/branches";
import type { Branch } from "../model/schema";

type ListState = { key: string; branches: Branch[]; isLoading: boolean; error: Error | null };

/** Puntos de la bodega. Pasa `null` cuando la cuenta no puede listarlos (sin acceso a `main`). */
export function useBranches(workspaceId: string | null) {
  const [state, setState] = useState<ListState | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    return subscribeBranches(
      workspaceId,
      (branches) => setState({ key: workspaceId, branches, isLoading: false, error: null }),
      (error) => {
        logger.firestoreError("useBranches", error, { path: `workspaces/${workspaceId}/branches` });
        setState({ key: workspaceId, branches: [], isLoading: false, error });
      },
    );
  }, [workspaceId]);

  if (!workspaceId) return { branches: [], isLoading: false, error: null };
  if (state?.key !== workspaceId) return { branches: [], isLoading: true, error: null };
  return state;
}

type ManyState = { key: string; branches: Record<string, Branch | null> };

/** Varios puntos por id: lo que usa quien sólo tiene acceso a algunos puntos. */
export function useBranchesById(workspaceId: string, branchIds: string[]) {
  const key = `${workspaceId}:${[...branchIds].sort().join(",")}`;
  const [state, setState] = useState<ManyState | null>(null);

  useEffect(() => {
    const ids = key.split(":")[1]?.split(",").filter(Boolean) ?? [];
    if (ids.length === 0) return;
    const unsubscribes = ids.map((branchId) =>
      subscribeBranch(
        workspaceId,
        branchId,
        (branch) =>
          setState((previous) => ({
            key,
            branches: { ...(previous?.key === key ? previous.branches : {}), [branchId]: branch },
          })),
        (error) => {
          logger.firestoreError("useBranchesById", error, {
            path: `workspaces/${workspaceId}/branches/${branchId}`,
          });
          setState((previous) => ({
            key,
            branches: { ...(previous?.key === key ? previous.branches : {}), [branchId]: null },
          }));
        },
      ),
    );
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
  }, [key, workspaceId]);

  const loaded = state?.key === key ? state.branches : {};
  return {
    branches: Object.values(loaded).filter((branch): branch is Branch => branch !== null),
    isLoading: branchIds.some((id) => !(id in loaded)),
  };
}
