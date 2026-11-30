"use client";

import { Loader2, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Transfer, TransferLineInput } from "@/entities/transfer";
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
import { saveTransfer } from "../api/transfers";

/**
 * Envía un borrador tal como está, desde la tabla (Ajustes 4). Las piezas quedan en camino y, a
 * crédito o por adelantado, nace el cargo; para cambiar algo antes, se edita desde el detalle.
 */
export function SendDraftButton({
  workspaceId,
  transfer,
}: {
  workspaceId: string;
  transfer: Transfer;
}) {
  const [busy, setBusy] = useState(false);
  const pieces = transfer.lines.reduce((sum, line) => sum + line.qty, 0);

  async function send() {
    setBusy(true);
    try {
      const result = await saveTransfer({
        workspaceId,
        transferId: transfer.id,
        send: true,
        transfer: {
          toLocationId: transfer.toLocationId,
          paymentMode: transfer.paymentMode,
          notes: transfer.notes,
          requestId: null,
          lines: transfer.lines.map((line) => ({
            productId: line.productId,
            // El borrador ya pasó la validación al guardarse: nunca trae "en reparación".
            condition: line.condition as TransferLineInput["condition"],
            qty: line.qty,
            unitIds: line.unitIds,
            branchPriceCents: line.branchPriceCents,
          })),
        },
      });
      result.warnings.forEach((warning) => toast.warning(warning));
      toast.success(`${transfer.folio} va en camino a ${transfer.toLocationName}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo enviar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Send />}
          Enviar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            ¿Enviar {transfer.folio} a {transfer.toLocationName}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            Salen {pieces} pieza(s) de la bodega principal y quedan en camino hasta que el punto las
            reciba. Para cambiar algo antes, ábrela y edítala.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>No</AlertDialogCancel>
          <AlertDialogAction onClick={() => void send()}>Sí, enviar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
