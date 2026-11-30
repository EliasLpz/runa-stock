"use client";

import { Loader2, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

/** Coincide si se escribió exactamente lo pedido (sin espacios de más; un correo sin importar
 * mayúsculas, como lo compara la ruta). */
export function matchesConfirmation(typed: string, expected: string): boolean {
  const value = typed.trim();
  if (!value || !expected) return false;
  return expected.includes("@")
    ? value.toLowerCase() === expected.toLowerCase()
    : value === expected;
}

export type ConfirmStep = "exporting" | "deleting";

const STEP_LABEL: Record<ConfirmStep, string> = {
  exporting: "Descargando la exportación…",
  deleting: "Eliminando…",
};

type TypeToConfirmDialogProps = {
  trigger: React.ReactNode;
  title: string;
  description: string;
  /** Lo que hay que escribir tal cual para habilitar el botón (enlace o correo). */
  expected: string;
  /** Detalle de lo que se borra; se pinta entre la advertencia y la caja de texto. */
  children?: React.ReactNode;
  /** Si no se puede borrar, el motivo: se enseña y no aparece la caja de texto. */
  blocked?: string | null;
  /** Mientras carga la vista previa, el botón queda deshabilitado. */
  isLoading?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Exporta y luego borra; avisa en qué paso va para el botón. */
  onConfirm: (step: (step: ConfirmStep) => void) => Promise<void>;
  successMessage: string;
};

/**
 * Confirmación de un borrado definitivo, al estilo de Google Cloud: hay que escribir el nombre
 * exacto (enlace o correo) para habilitar el botón, y antes de borrar se descarga la exportación.
 * La ruta vuelve a exigir lo mismo: esto es la mitad de la UI.
 */
export function TypeToConfirmDialog({
  trigger,
  title,
  description,
  expected,
  children,
  blocked = null,
  isLoading = false,
  onOpenChange,
  onConfirm,
  successMessage,
}: TypeToConfirmDialogProps) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [step, setStep] = useState<ConfirmStep | null>(null);
  const busy = step !== null;
  const canConfirm = !busy && !isLoading && !blocked && matchesConfirmation(typed, expected);

  function changeOpen(next: boolean) {
    if (busy) return;
    setOpen(next);
    if (!next) setTyped("");
    onOpenChange?.(next);
  }

  async function handleConfirm() {
    try {
      await onConfirm(setStep);
      toast.success(successMessage);
      setStep(null);
      changeOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar");
      setStep(null);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <p>
            No se puede deshacer. Antes de eliminar se descarga la exportación en JSON; si la
            descarga falla, no se borra nada.
          </p>
        </div>

        {children}

        {blocked ? (
          <p className="rounded-lg border border-border bg-muted p-3 text-sm text-foreground">
            {blocked}
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label
              htmlFor={inputId}
              className="block leading-relaxed font-normal text-muted-foreground"
            >
              Para confirmar, escribe{" "}
              <span className="font-mono font-semibold break-all text-foreground">{expected}</span>
            </Label>
            <Input
              id={inputId}
              value={typed}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              disabled={busy}
              onChange={(event) => setTyped(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && canConfirm) void handleConfirm();
              }}
              className="font-mono"
            />
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
          <Button variant="destructive" disabled={!canConfirm} onClick={handleConfirm}>
            {busy && <Loader2 className="animate-spin" />}
            {step ? STEP_LABEL[step] : "Descargar y eliminar"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
