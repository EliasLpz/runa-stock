"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { LedgerPaymentMethod } from "@/entities/ledger";
import { MANUAL_PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/entities/sale";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import { recordBranchAdjustment, recordBranchPayment } from "../api/ledger";

type Props = {
  workspaceId: string;
  branchId: string;
  branchName: string;
  balanceCents: number;
  open: boolean;
  onClose: () => void;
};

/** Abono del punto (D-9.3). Avisa si deja saldo a favor, pero lo deja registrar. */
export function BranchPaymentDialog({
  workspaceId,
  branchId,
  branchName,
  balanceCents,
  open,
  onClose,
}: Props) {
  const { isOffline } = useNetworkStatus();
  const [amount, setAmount] = useState(balanceCents > 0 ? (balanceCents / 100).toFixed(2) : "");
  const [method, setMethod] = useState<LedgerPaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const cents = parsePesosInput(amount);
  const valid = cents !== null && !Number.isNaN(cents) && cents >= 1;

  async function submit() {
    if (!valid || cents === null) return;
    setBusy(true);
    try {
      await recordBranchPayment({
        workspaceId,
        branchId,
        amountCents: cents,
        method,
        note: note.trim() || null,
      });
      toast.success(`Pago de ${formatCents(cents)} registrado`);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo registrar el pago");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pago de {branchName}</DialogTitle>
          <DialogDescription>
            Debe <span className="font-mono">{formatCents(Math.max(0, balanceCents))}</span>.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ledger-amount">Monto</Label>
            <Input
              id="ledger-amount"
              inputMode="decimal"
              className="font-mono"
              aria-invalid={!valid}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ledger-method">Método</Label>
            <Select value={method} onValueChange={(next) => setMethod(next as LedgerPaymentMethod)}>
              <SelectTrigger id="ledger-method" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MANUAL_PAYMENT_METHODS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {PAYMENT_METHOD_LABELS[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {valid && cents !== null && cents > balanceCents && (
          <p className="text-sm text-muted-foreground">
            Deja un saldo a favor del punto de{" "}
            <span className="font-mono">{formatCents(cents - Math.max(0, balanceCents))}</span>.
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ledger-note">Nota (opcional)</Label>
          <Textarea
            id="ledger-note"
            value={note}
            maxLength={500}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        <DialogFooter>
          <Button onClick={() => void submit()} disabled={busy || isOffline || !valid}>
            {busy && <Loader2 className="animate-spin" />}
            Registrar pago
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Ajuste con motivo (D-9.1): corrige el libro sin editarlo. */
export function BranchAdjustmentDialog({
  workspaceId,
  branchId,
  branchName,
  open,
  onClose,
}: Omit<Props, "balanceCents">) {
  const { isOffline } = useNetworkStatus();
  const [amount, setAmount] = useState("");
  const [inFavor, setInFavor] = useState(true);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const cents = parsePesosInput(amount);
  const valid = cents !== null && !Number.isNaN(cents) && cents >= 1 && reason.trim() !== "";

  async function submit() {
    if (!valid || cents === null) return;
    setBusy(true);
    try {
      await recordBranchAdjustment({
        workspaceId,
        branchId,
        amountCents: inFavor ? -cents : cents,
        reason: reason.trim(),
      });
      toast.success("Ajuste registrado");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo registrar el ajuste");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajuste a {branchName}</DialogTitle>
          <DialogDescription>
            El libro no se edita: el ajuste queda como un asiento más, con su motivo.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="adjust-amount">Monto</Label>
          <Input
            id="adjust-amount"
            inputMode="decimal"
            className="font-mono"
            placeholder="0.00"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </div>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="text-foreground">
            {inFavor
              ? "A favor del punto (baja lo que debe)"
              : "En contra del punto (sube lo que debe)"}
          </span>
          <Switch checked={inFavor} onCheckedChange={setInFavor} aria-label="A favor del punto" />
        </label>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="adjust-reason">Motivo</Label>
          <Textarea
            id="adjust-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Pieza dañada en el traslado, error de captura…"
          />
        </div>
        <DialogFooter>
          <Button onClick={() => void submit()} disabled={busy || isOffline || !valid}>
            {busy && <Loader2 className="animate-spin" />}
            Registrar ajuste
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
