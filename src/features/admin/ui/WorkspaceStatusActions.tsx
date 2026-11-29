"use client";

import {
  nextWorkspaceStatus,
  type Workspace,
  type WorkspaceStatusAction,
} from "@/entities/workspace";
import { Button } from "@/shared/ui/button";
import { changeWorkspaceStatus } from "../api/admin-status";
import { StatusActionDialog } from "./StatusActionDialog";

const ACTION_COPY: Record<
  WorkspaceStatusAction,
  { label: string; title: (name: string) => string; description: string; success: string }
> = {
  approve: {
    label: "Aprobar",
    title: (name) => `¿Aprobar "${name}"?`,
    description: "La bodega empieza a operar de inmediato: su dueño y su gente ya pueden trabajar.",
    success: "Bodega aprobada",
  },
  suspend: {
    label: "Suspender",
    title: (name) => `¿Suspender "${name}"?`,
    description:
      "Nadie de esta bodega ni de sus puntos podrá operar hasta que la reactives. No se borra nada.",
    success: "Bodega suspendida",
  },
  reactivate: {
    label: "Reactivar",
    title: (name) => `¿Reactivar "${name}"?`,
    description: "Vuelve a operar con todo lo que tenía al suspenderse.",
    success: "Bodega reactivada",
  },
};

/** Botones de las transiciones válidas desde el estado actual (las mismas que acepta la ruta). */
export function WorkspaceStatusActions({ workspace }: { workspace: Workspace }) {
  const actions = (Object.keys(ACTION_COPY) as WorkspaceStatusAction[]).filter(
    (action) => nextWorkspaceStatus(workspace.status, action) !== null,
  );

  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {actions.map((action) => {
        const copy = ACTION_COPY[action];
        const destructive = action === "suspend";
        return (
          <StatusActionDialog
            key={action}
            trigger={
              <Button size="sm" variant={destructive ? "destructive" : "outline"}>
                {copy.label}
              </Button>
            }
            title={copy.title(workspace.name)}
            description={copy.description}
            confirmLabel={copy.label}
            destructive={destructive}
            requireReason={destructive}
            successMessage={copy.success}
            onConfirm={(reason) => changeWorkspaceStatus(workspace.workspaceId, action, reason)}
          />
        );
      })}
    </div>
  );
}
