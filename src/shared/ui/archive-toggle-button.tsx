"use client";

import { Archive, ArchiveRestore, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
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
} from "./alert-dialog";
import { Button } from "./button";

/**
 * Archivar / reactivar con confirmación (convención: archivar en vez de borrar). Archivar pide
 * confirmar; reactivar no, porque no quita nada.
 */
export function ArchiveToggleButton({
  archived,
  noun,
  description,
  onToggle,
  size = "sm",
}: {
  archived: boolean;
  /** "el producto", "el proveedor"… */
  noun: string;
  description: string;
  onToggle: (archive: boolean) => Promise<void>;
  size?: "sm" | "default";
}) {
  const [isSaving, setIsSaving] = useState(false);

  async function run(archive: boolean) {
    setIsSaving(true);
    try {
      await onToggle(archive);
      toast.success(archive ? "Archivado" : "Reactivado");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo completar");
    } finally {
      setIsSaving(false);
    }
  }

  if (archived) {
    return (
      <Button size={size} variant="outline" disabled={isSaving} onClick={() => void run(false)}>
        {isSaving ? <Loader2 className="animate-spin" /> : <ArchiveRestore />}
        Reactivar
      </Button>
    );
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size={size} variant="ghost" disabled={isSaving}>
          {isSaving ? <Loader2 className="animate-spin" /> : <Archive />}
          Archivar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Archivar {noun}?</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={() => void run(true)}>Archivar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
