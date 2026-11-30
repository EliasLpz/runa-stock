"use client";

import { Loader2, Lock } from "lucide-react";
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
} from "@/shared/ui/alert-dialog";
import { Button } from "@/shared/ui/button";
import { closePurchaseOrder } from "../api/purchase-orders";

/** Cierra la orden con confirmación: después ya no se recibe ni se edita. */
export function ClosePurchaseOrderButton({
  workspaceId,
  orderId,
  folio,
}: {
  workspaceId: string;
  orderId: string;
  folio: string;
}) {
  const [running, setRunning] = useState(false);

  async function run() {
    setRunning(true);
    try {
      const { warnings } = await closePurchaseOrder(workspaceId, orderId);
      if (warnings.length > 0) {
        toast.warning(`${folio} cerrada con avisos`, { description: warnings.join(" ") });
      } else {
        toast.success(`${folio} cerrada`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cerrar la orden");
    } finally {
      setRunning(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="outline" disabled={running}>
          {running ? <Loader2 className="animate-spin" /> : <Lock />}
          Cerrar orden
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Cerrar {folio}?</AlertDialogTitle>
          <AlertDialogDescription>
            Cerrar no mete nada al inventario: lo clasificado ya está dentro. Sólo le pone candado:
            ya no se podrán contar piezas ni editar sus líneas. No debe quedar nada por revisar y
            los lotes surtidos deben estar prorrateados.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={() => void run()}>Cerrar orden</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
