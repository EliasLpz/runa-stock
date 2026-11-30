"use client";

import { Link2, Loader2, PenLine } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { MAX_IDENTITY_CHANGES } from "@/entities/username";
import type { Workspace } from "@/entities/workspace";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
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
import { renameWorkspace } from "../api/identity";
import { IdentityFields, useIdentityDraft } from "./IdentityFields";

/**
 * Nombre y enlace de la bodega (Ajustes 5): con los que la ve su gente en el encabezado y los que
 * llevan su panel y su tienda. El dueño los cambia una sola vez; después, sólo soporte.
 */
export function IdentityCard({ workspace }: { workspace: Workspace }) {
  const [open, setOpen] = useState(false);
  const left = Math.max(0, MAX_IDENTITY_CHANGES - workspace.identityChangeCount);

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-2.5">
        <Link2 className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-foreground uppercase">{workspace.name}</span>
          <span className="truncate font-mono text-sm text-muted-foreground">
            /{workspace.username}
          </span>
          <span className="text-xs text-muted-foreground">
            {left > 0
              ? `Puedes cambiar el nombre y el enlace ${left === 1 ? "una vez" : `${left} veces`}; después quedan fijos.`
              : "Ya usaste tu cambio de nombre y enlace. Si necesitas otro, pídelo a soporte."}
          </span>
        </div>
      </div>
      {left > 0 && (
        <Button variant="outline" className="shrink-0" onClick={() => setOpen(true)}>
          <PenLine />
          Cambiar nombre y enlace
        </Button>
      )}
      {open && <RenameDialog workspace={workspace} left={left} onClose={() => setOpen(false)} />}
    </section>
  );
}

function RenameDialog({
  workspace,
  left,
  onClose,
}: {
  workspace: Workspace;
  left: number;
  onClose: () => void;
}) {
  const { isOffline } = useNetworkStatus();
  const draft = useIdentityDraft(workspace.workspaceId, {
    name: workspace.name,
    username: workspace.username,
  });
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!draft.ready || !draft.slug) return;
    setBusy(true);
    try {
      const result = await renameWorkspace(workspace.workspaceId, {
        name: draft.name.trim(),
        username: draft.slug,
      });
      toast.success(`Ahora es ${result.name}`);
      // El panel vive bajo el enlace: se abre en el nuevo (el viejo sigue llegando aquí).
      if (result.username !== workspace.username) {
        window.location.assign(
          window.location.pathname.replace(`/${workspace.username}`, `/${result.username}`),
        );
        return;
      }
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cambiar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nombre y enlace de la bodega</DialogTitle>
          <DialogDescription>
            {left === 1
              ? "Tienes un solo cambio: después quedan fijos."
              : `Te quedan ${left} cambios.`}{" "}
            Los enlaces que ya compartiste siguen funcionando.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <IdentityFields draft={draft} idPrefix="identity" />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={busy || isOffline || !draft.ready} onClick={() => void submit()}>
            {busy && <Loader2 className="animate-spin" />}
            Usar mi cambio
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
