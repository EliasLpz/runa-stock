"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { LocationAccess } from "@/entities/location";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";
import { updateMemberAccess, type TeamMemberRow } from "../api/team";
import { AccessEditor, type EditableLocation } from "./AccessEditor";

/** Cambiar el rol por ubicación. Sólo se editan las ubicaciones que quien edita administra; el
 * servidor conserva el resto del acceso de la persona. */
export function EditAccessDialog({
  workspaceId,
  member,
  locations,
}: {
  workspaceId: string;
  member: TeamMemberRow;
  locations: EditableLocation[];
}) {
  const [open, setOpen] = useState(false);
  const [access, setAccess] = useState<LocationAccess>(member.access);
  const [isSaving, setIsSaving] = useState(false);
  const label = member.displayName ?? member.email ?? "esta persona";

  async function save() {
    if (Object.keys(access).length === 0) {
      toast.error("Deja al menos una ubicación, o usa Quitar");
      return;
    }
    setIsSaving(true);
    try {
      await updateMemberAccess(workspaceId, member.uid, access);
      toast.success("Acceso actualizado");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setAccess(member.access);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Editar
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Acceso de {label}</DialogTitle>
          <DialogDescription>El cambio aplica en cuanto guardas.</DialogDescription>
        </DialogHeader>
        <AccessEditor locations={locations} value={access} onChange={setAccess} />
        <DialogFooter>
          <Button onClick={save} disabled={isSaving}>
            {isSaving && <Loader2 className="animate-spin" />}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
