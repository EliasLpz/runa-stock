"use client";

import { useEffect, useState } from "react";
import { logger } from "@/shared/lib/logger";
import { subscribeWorkspace } from "../api/workspace";
import type { Workspace } from "../model/schema";

type State = {
  workspaceId: string;
  workspace: Workspace | null;
  isLoading: boolean;
  error: Error | null;
};

/** Documento raíz de una bodega en vivo. `error` con `permission-denied` significa que la cuenta
 * no puede verla (no es dueña, está suspendida o, desde la Fase 2, no es miembro). */
export function useWorkspace(workspaceId: string | null) {
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    return subscribeWorkspace(
      workspaceId,
      (workspace) => setState({ workspaceId, workspace, isLoading: false, error: null }),
      (error) => {
        logger.firestoreError("useWorkspace", error, { path: `workspaces/${workspaceId}` });
        setState({ workspaceId, workspace: null, isLoading: false, error });
      },
    );
  }, [workspaceId]);

  if (!workspaceId || state?.workspaceId !== workspaceId) {
    return { workspace: null, isLoading: Boolean(workspaceId), error: null };
  }
  return { workspace: state.workspace, isLoading: state.isLoading, error: state.error };
}
