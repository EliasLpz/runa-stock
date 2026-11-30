"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Sale } from "@/entities/sale";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { cancelSale } from "../api/sales";

/** Cancelar (D-7.6): pide motivo; las piezas regresan y se revierte la consignación. */
export function CancelSaleDialog({
  workspaceId,
  sale,
  open,
  onClose,
}: {
  workspaceId: string;
  sale: Sale;
  open: boolean;
  onClose: () => void;
}) {
  const { isOffline } = useNetworkStatus();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!reason.trim()) return;
    setBusy(true);
    try {
      await cancelSale(workspaceId, sale.id, reason.trim());
      toast.success(`${sale.folio} cancelada`);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cancelar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Cancelar {sale.folio}?</DialogTitle>
          <DialogDescription>
            Las piezas regresan a {sale.locationName}. La venta no se borra: queda cancelada con su
            motivo.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cancel-reason">Motivo</Label>
          <Textarea
            id="cancel-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Se equivocó de pieza, devolución del cliente…"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            No
          </Button>
          <Button
            variant="destructive"
            onClick={() => void submit()}
            disabled={busy || isOffline || !reason.trim()}
          >
            {busy && <Loader2 className="animate-spin" />}
            Sí, cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
