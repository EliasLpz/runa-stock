"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { saleBalanceCents, type PaymentMethod, type Sale } from "@/entities/sale";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { parsePesosInput } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { addSalePayment, cancelSale } from "../api/sales";
import { MethodSelect } from "./SaleFields";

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

/** Abono a lo que falta por cobrar. */
export function AddPaymentDialog({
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
  const balance = saleBalanceCents(sale);
  const [amount, setAmount] = useState((balance / 100).toFixed(2));
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [busy, setBusy] = useState(false);
  const cents = parsePesosInput(amount);
  const valid = cents !== null && !Number.isNaN(cents) && cents >= 1 && cents <= balance;

  async function submit() {
    if (!valid || cents === null) return;
    setBusy(true);
    try {
      await addSalePayment(workspaceId, sale.id, cents, method);
      toast.success(`Abono de ${formatCents(cents)} registrado`);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo registrar el abono");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Abonar a {sale.folio}</DialogTitle>
          <DialogDescription>
            Falta por cobrar <span className="font-mono">{formatCents(balance)}</span>.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="payment-amount">Monto</Label>
            <Input
              id="payment-amount"
              inputMode="decimal"
              className="font-mono"
              aria-invalid={!valid}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
          <MethodSelect value={method} onChange={setMethod} id="payment-method" />
        </div>
        <DialogFooter>
          <Button onClick={() => void submit()} disabled={busy || isOffline || !valid}>
            {busy && <Loader2 className="animate-spin" />}
            Registrar abono
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
