"use client";

import { Loader2 } from "lucide-react";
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
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";

type StatusActionDialogProps = {
  trigger: React.ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  /** Pide un motivo (mínimo 3 caracteres) antes de confirmar. */
  requireReason?: boolean;
  onConfirm: (reason: string | undefined) => Promise<void>;
  successMessage: string;
};

/** Confirmación de un cambio de estado del super admin, con motivo cuando aplica. */
export function StatusActionDialog({
  trigger,
  title,
  description,
  confirmLabel,
  destructive = false,
  requireReason = false,
  onConfirm,
  successMessage,
}: StatusActionDialogProps) {
  const reasonId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const trimmed = reason.trim();
  const canConfirm = !isSaving && (!requireReason || trimmed.length >= 3);

  async function handleConfirm() {
    setIsSaving(true);
    try {
      await onConfirm(trimmed || undefined);
      toast.success(successMessage);
      setOpen(false);
      setReason("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo completar la acción");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !isSaving && setOpen(next)}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {requireReason && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={reasonId}>Motivo</Label>
            <Textarea
              id={reasonId}
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Se muestra a la cuenta o bodega afectada"
            />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSaving}>Cancelar</AlertDialogCancel>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={!canConfirm}
            onClick={handleConfirm}
          >
            {isSaving && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
