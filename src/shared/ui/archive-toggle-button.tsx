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
  iconOnly = false,
}: {
  archived: boolean;
  /** "el producto", "el proveedor"… */
  noun: string;
  description: string;
  onToggle: (archive: boolean) => Promise<void>;
  size?: "sm" | "default";
  /** Sólo el ícono (acciones de una fila de tabla). */
  iconOnly?: boolean;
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
      <Button
        size={iconOnly ? "icon-sm" : size}
        variant={iconOnly ? "ghost" : "outline"}
        disabled={isSaving}
        onClick={() => void run(false)}
        aria-label={iconOnly ? "Reactivar" : undefined}
        title={iconOnly ? "Reactivar" : undefined}
      >
        {isSaving ? <Loader2 className="animate-spin" /> : <ArchiveRestore />}
        {!iconOnly && "Reactivar"}
      </Button>
    );
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          size={iconOnly ? "icon-sm" : size}
          variant="ghost"
          disabled={isSaving}
          aria-label={iconOnly ? "Archivar" : undefined}
          title={iconOnly ? "Archivar" : undefined}
        >
          {isSaving ? <Loader2 className="animate-spin" /> : <Archive />}
          {!iconOnly && "Archivar"}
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
