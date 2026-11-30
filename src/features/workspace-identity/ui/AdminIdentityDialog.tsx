"use client";

import { Loader2, PenLine, RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { MAX_IDENTITY_CHANGES } from "@/entities/username";
import type { Workspace } from "@/entities/workspace";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/responsive-dialog";
import { adminRenameWorkspace, adminResetIdentityChanges } from "../api/identity";
import { IdentityFields, useIdentityDraft } from "./IdentityFields";

/**
 * Soporte del super admin (Ajustes 5): renombrar una bodega sin gastarle su cambio, o devolverle
 * su cambio para que el dueño lo use desde su pantalla.
 */
export function AdminIdentityDialog({ workspace }: { workspace: Workspace }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <PenLine />
        Nombre
      </Button>
      {open && <AdminDialog workspace={workspace} onClose={() => setOpen(false)} />}
    </>
  );
}

function AdminDialog({ workspace, onClose }: { workspace: Workspace; onClose: () => void }) {
  const draft = useIdentityDraft(workspace.workspaceId, {
    name: workspace.name,
    username: workspace.username,
  });
  const [busy, setBusy] = useState<"rename" | "reset" | null>(null);
  const used = workspace.identityChangeCount >= MAX_IDENTITY_CHANGES;

  async function rename() {
    if (!draft.ready || !draft.slug) return;
    setBusy("rename");
    try {
      await adminRenameWorkspace(workspace.workspaceId, {
        name: draft.name.trim(),
        username: draft.slug,
      });
      toast.success("Bodega renombrada (sin gastar su cambio)");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo renombrar");
    } finally {
      setBusy(null);
    }
  }

  async function reset() {
    setBusy("reset");
    try {
      await adminResetIdentityChanges(workspace.workspaceId);
      toast.success("Se le devolvió su cambio de nombre y enlace");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo reponer");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nombre y enlace de {workspace.name}</DialogTitle>
          <DialogDescription>
            {used ? "El dueño ya usó su cambio." : "El dueño todavía tiene su cambio disponible."}{" "}
            Renombrar desde aquí no se lo gasta.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <IdentityFields draft={draft} idPrefix="admin-identity" />
          {used && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
              <p className="text-sm text-muted-foreground">
                O devuélvele su cambio para que lo use desde su pantalla.
              </p>
              <Button
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={() => void reset()}
              >
                {busy === "reset" ? <Loader2 className="animate-spin" /> : <RotateCcw />}
                Devolver cambio
              </Button>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy !== null || !draft.ready} onClick={() => void rename()}>
            {busy === "rename" && <Loader2 className="animate-spin" />}
            Renombrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
