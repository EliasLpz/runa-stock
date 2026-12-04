"use client";

import { Loader2, Undo2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useActiveLocation } from "@/entities/location";
import { canManagePaymentAccount, refundablePayments } from "@/entities/payment";
import {
  PAYMENT_METHOD_LABELS,
  REFUND_REASON_MAX,
  type RefundLogEntry,
  type SalePayment,
} from "@/entities/sale";
import { useCurrentUserId } from "@/entities/session";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/responsive-dialog";
import { Textarea } from "@/shared/ui/textarea";
import { refundProviderPayment } from "../api/online-payments";

type Target = { kind: "sale" | "quotation"; id: string };

const dateTime = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });

/**
 * "Reembolsar en Mercado Pago" (Fase 22, D-22.1 y D-22.2): sólo el admin de la ubicación del
 * documento (el que conecta la cuenta) y sólo pagos que entraron por Mercado Pago. Elige el pago,
 * el monto y el motivo; el abono negativo aparece solo al confirmarlo Mercado Pago.
 */
export function RefundButton({
  workspaceId,
  target,
  locationId,
  payments,
}: {
  workspaceId: string;
  target: Target;
  locationId: string;
  payments: SalePayment[];
}) {
  const uid = useCurrentUserId();
  const active = useActiveLocation();
  const { flags } = useWorkspaceFeatureFlags(workspaceId);
  const { isOffline } = useNetworkStatus();
  const [open, setOpen] = useState(false);
  const [dialogKey, setDialogKey] = useState(0);
  const refundable = refundablePayments(payments);
  const canRefund =
    flags.enableOnlinePayments &&
    active.locationId === locationId &&
    canManagePaymentAccount({ locationId, isOwner: uid === workspaceId, role: active.role });
  if (!canRefund || refundable.length === 0) return null;

  return (
    <>
      <Button
        variant="outline"
        disabled={isOffline}
        onClick={() => {
          setDialogKey((key) => key + 1);
          setOpen(true);
        }}
      >
        <Undo2 />
        Reembolsar
      </Button>
      <RefundDialog
        key={dialogKey}
        open={open}
        onClose={() => setOpen(false)}
        workspaceId={workspaceId}
        target={target}
        refundable={refundable}
      />
    </>
  );
}

function RefundDialog({
  open,
  onClose,
  workspaceId,
  target,
  refundable,
}: {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  target: Target;
  refundable: ReturnType<typeof refundablePayments>;
}) {
  const [reference, setReference] = useState(refundable[0]?.reference ?? "");
  const selected = refundable.find((item) => item.reference === reference) ?? refundable[0]!;
  const [raw, setRaw] = useState(centsToInput(selected.remainingCents));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = parsePesosInput(raw);
  const amountError =
    parsed === null || Number.isNaN(parsed) || parsed <= 0
      ? "Escribe un monto"
      : parsed > selected.remainingCents
        ? `No puede ser más de lo que queda de ese pago (${formatCents(selected.remainingCents)})`
        : null;
  const reasonError = reason.trim().length < 3 ? "Escribe el motivo" : null;

  async function submit() {
    if (amountError || reasonError || parsed === null) return;
    setBusy(true);
    try {
      await refundProviderPayment({
        workspaceId,
        target,
        reference: selected.reference,
        amountCents: parsed === selected.remainingCents ? null : parsed,
        reason: reason.trim(),
      });
      toast.success(`Reembolso de ${formatCents(parsed)} hecho en Mercado Pago`);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo reembolsar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reembolsar en Mercado Pago</DialogTitle>
          <DialogDescription>
            El dinero regresa a la tarjeta o cuenta con que pagó el cliente. No se puede deshacer.
            La venta no se cancela: si regresó la mercancía, cancélala aparte.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-medium text-foreground">Pago</legend>
            {refundable.map((item) => (
              <label
                key={item.reference}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm",
                  item.reference === selected.reference
                    ? "border-primary bg-muted/60"
                    : "border-border",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <input
                    type="radio"
                    name="refund-payment"
                    className="accent-primary"
                    checked={item.reference === selected.reference}
                    onChange={() => {
                      setReference(item.reference);
                      setRaw(centsToInput(item.remainingCents));
                    }}
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-foreground">
                      {PAYMENT_METHOD_LABELS[item.method]} · {item.byName}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {dateTime.format(item.at)} · {item.reference}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-right font-mono text-foreground">
                  {formatCents(item.remainingCents)}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refund-amount">Monto a devolver</Label>
            <Input
              id="refund-amount"
              inputMode="decimal"
              className="font-mono"
              value={raw}
              onChange={(event) => setRaw(event.target.value)}
              aria-invalid={amountError !== null}
            />
            <p
              className={amountError ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
            >
              {amountError ??
                (selected.refundedCents > 0
                  ? `Ya se devolvieron ${formatCents(selected.refundedCents)} de este pago.`
                  : "Puedes devolver una parte.")}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refund-reason">Motivo</Label>
            <Textarea
              id="refund-reason"
              rows={2}
              maxLength={REFUND_REASON_MAX}
              placeholder="Por ejemplo: devolvió el cargador, no le quedó"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={() => void submit()}
            disabled={busy || amountError !== null || reasonError !== null}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Undo2 />}
            Reembolsar{" "}
            {parsed !== null && !Number.isNaN(parsed) && parsed > 0 && (
              <span className="font-mono">{formatCents(parsed)}</span>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Los reembolsos hechos desde Runa con su motivo (D-22.3). */
export function RefundLogNote({ log }: { log: RefundLogEntry[] }) {
  if (log.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4">
      <h2 className="text-sm font-medium text-foreground">Reembolsos en Mercado Pago</h2>
      <ul className="flex flex-col gap-1.5">
        {[...log].reverse().map((entry) => (
          <li key={`${entry.at}-${entry.reference}`} className="flex flex-col text-sm">
            <span className="text-foreground">
              <span className="font-mono">{formatCents(entry.amountCents)}</span> · {entry.reason}
            </span>
            <span className="text-xs text-muted-foreground">
              {dateTime.format(entry.at)}
              {entry.byName ? ` · ${entry.byName}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
