"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { nextBranchStatus, type Branch, type BranchStatusAction } from "@/entities/branch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { changeBranchStatus } from "../api/branch-status";

const COPY: Record<BranchStatusAction, { label: string; description: string; success: string }> = {
  suspend: {
    label: "Suspender",
    description:
      "Su gente deja de poder operar ahí de inmediato (conservan sus otras ubicaciones). No se borra nada.",
    success: "Punto suspendido",
  },
  archive: {
    label: "Archivar",
    description:
      "Deja de aparecer en el selector y nadie opera ahí. Su historial se conserva y puedes reactivarlo.",
    success: "Punto archivado",
  },
  reactivate: {
    label: "Reactivar",
    description: "Su gente vuelve a operar ahí con el mismo acceso que tenía.",
    success: "Punto reactivado",
  },
};

export function BranchStatusActions({
  workspaceId,
  branch,
}: {
  workspaceId: string;
  branch: Branch;
}) {
  const [pending, setPending] = useState<BranchStatusAction | null>(null);
  const actions = (Object.keys(COPY) as BranchStatusAction[]).filter(
    (action) => nextBranchStatus(branch.status, action) !== null,
  );

  async function run(action: BranchStatusAction) {
    setPending(action);
    try {
      await changeBranchStatus(workspaceId, branch.id, action);
      toast.success(COPY[action].success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cambiar el estado");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {actions.map((action) => (
        <AlertDialog key={action}>
          <AlertDialogTrigger asChild>
            <Button
              size="sm"
              variant={action === "reactivate" ? "outline" : "ghost"}
              disabled={pending !== null}
            >
              {pending === action && <Loader2 className="animate-spin" />}
              {COPY[action].label}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                ¿{COPY[action].label} “{branch.name}”?
              </AlertDialogTitle>
              <AlertDialogDescription>{COPY[action].description}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                variant={action === "reactivate" ? "default" : "destructive"}
                onClick={() => void run(action)}
              >
                {COPY[action].label}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ))}
    </div>
  );
}
