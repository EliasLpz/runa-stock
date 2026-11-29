"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS } from "@/entities/inventory";
import { quotationExpired, type Quotation } from "@/entities/quotation";
import { MethodSelect, type PaymentMethod } from "@/entities/sale";
import { useSellData } from "@/features/sales";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { useNow } from "@/shared/hooks/useNow";
import { formatCents } from "@/shared/lib/format";
import { parsePesosInput } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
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
import {
  addQuotationPayment,
  approveQuotation,
  rejectQuotation,
  reopenQuotation,
} from "../api/quotations";
import { approvalShortages } from "../model/editor";

type DialogProps = {
  workspaceId: string;
  quotation: Quotation;
  open: boolean;
  onClose: () => void;
};

/**
 * Aprobar (D-8.3): se vuelve venta y descuenta el inventario de la ubicación. Los serializados
 * piden sus series; si lo que va por cantidad no alcanza, avisa y deja seguir (queda en negativo).
 */
export function ApproveQuotationDialog({
  workspaceId,
  quotation,
  open,
  onClose,
  onApproved,
}: DialogProps & { onApproved: (saleId: string) => void }) {
  const { isOffline } = useNetworkStatus();
  const now = useNow();
  const { context } = useSellData(open);
  const [units, setUnits] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  const available = (productId: string, condition: string) =>
    context.stock.find((row) => row.productId === productId && row.condition === condition)?.qty ??
    0;
  const shortages = approvalShortages(quotation, available);
  const serialLines = quotation.lines.filter(
    (line) => line.kind === "product" && line.serialized && line.productId,
  );
  const taken = new Set(Object.values(units).flat());
  const serialsReady = serialLines.every((line) => (units[line.lineId] ?? []).length === line.qty);
  const expired = quotationExpired(quotation, now);

  async function submit() {
    setBusy(true);
    try {
      const result = await approveQuotation(workspaceId, quotation.id, units);
      toast.success(`${quotation.folio} aprobada: venta ${result.folio}`);
      for (const warning of result.warnings) toast.warning(warning);
      onApproved(result.saleId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo aprobar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>¿Aprobar {quotation.folio}?</DialogTitle>
          <DialogDescription>
            Se registra la venta en {quotation.locationName} por{" "}
            <span className="font-mono">{formatCents(quotation.totalCents)}</span> y se descuenta el
            inventario.
            {quotation.paidCents > 0 && (
              <>
                {" "}
                Los anticipos (<span className="font-mono">{formatCents(quotation.paidCents)}</span>
                ) pasan a la venta.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {expired && (
          <p className="flex items-center gap-1 text-sm text-destructive">
            <AlertTriangle className="size-4" aria-hidden />
            La vigencia ya venció. Puedes aprobarla igual.
          </p>
        )}

        {serialLines.map((line) => {
          const chosen = units[line.lineId] ?? [];
          const options = context.units.filter(
            (unit) =>
              unit.productId === line.productId &&
              unit.condition === line.condition &&
              (!taken.has(unit.id) || chosen.includes(unit.id)),
          );
          return (
            <div key={line.lineId} className="flex flex-col gap-2">
              <p className="text-sm text-foreground">
                {line.description}{" "}
                <span className="text-muted-foreground">
                  · {line.condition ? CONDITION_LABELS[line.condition] : ""} · elige{" "}
                  <span className="font-mono">{line.qty}</span> (
                  <span className="font-mono">{chosen.length}</span>)
                </span>
              </p>
              {options.length === 0 ? (
                <p className="text-xs text-destructive">
                  No hay series disponibles aquí. Recíbelas o asígnalas antes de aprobar.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {options.map((unit) => (
                    <label
                      key={unit.id}
                      className="flex items-center gap-2 rounded-lg border border-border px-2 py-1 text-sm"
                    >
                      <Checkbox
                        checked={chosen.includes(unit.id)}
                        disabled={!chosen.includes(unit.id) && chosen.length >= line.qty}
                        onCheckedChange={(checked) =>
                          setUnits((current) => ({
                            ...current,
                            [line.lineId]:
                              checked === true
                                ? [...chosen, unit.id]
                                : chosen.filter((id) => id !== unit.id),
                          }))
                        }
                      />
                      <span className="font-mono">{unit.serial}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {shortages.length > 0 && (
          <div className="flex flex-col gap-1 rounded-lg border border-border bg-muted p-3 text-sm">
            <p className="flex items-center gap-1 font-medium text-destructive">
              <AlertTriangle className="size-4" aria-hidden />
              No alcanza el inventario de aquí
            </p>
            {shortages.map((shortage) => (
              <p key={shortage.lineId} className="text-foreground">
                {shortage.description}: faltan <span className="font-mono">{shortage.missing}</span>
              </p>
            ))}
            <p className="text-xs text-muted-foreground">
              Puedes aprobar igual: el inventario queda en negativo hasta que llegue lo que falta.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            No
          </Button>
          <Button onClick={() => void submit()} disabled={busy || isOffline || !serialsReady}>
            {busy && <Loader2 className="animate-spin" />}
            {shortages.length > 0 ? "Aprobar de todos modos" : "Sí, aprobar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Rechazar (terminal): motivo opcional. */
export function RejectQuotationDialog({ workspaceId, quotation, open, onClose }: DialogProps) {
  const { isOffline } = useNetworkStatus();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      await rejectQuotation(workspaceId, quotation.id, reason.trim() || null);
      toast.success(`${quotation.folio} rechazada`);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo rechazar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Rechazar {quotation.folio}?</DialogTitle>
          <DialogDescription>
            Queda cerrada. Sólo el admin puede regresarla a borrador.
            {quotation.paidCents > 0 && (
              <>
                {" "}
                Tiene anticipos por{" "}
                <span className="font-mono">{formatCents(quotation.paidCents)}</span>: devuélvelos
                por fuera.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reject-reason">Motivo (opcional)</Label>
          <Textarea
            id="reject-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Le pareció caro, compró en otro lado…"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            No
          </Button>
          <Button variant="destructive" onClick={() => void submit()} disabled={busy || isOffline}>
            {busy && <Loader2 className="animate-spin" />}
            Sí, rechazar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Descongelar (sólo admin, D-8.1): vuelve a borrador para corregirla y emitirla otra vez. */
export function ReopenQuotationDialog({ workspaceId, quotation, open, onClose }: DialogProps) {
  const { isOffline } = useNetworkStatus();
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      await reopenQuotation(workspaceId, quotation.id);
      toast.success(`${quotation.folio} volvió a borrador`);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo descongelar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Descongelar {quotation.folio}?</DialogTitle>
          <DialogDescription>
            Vuelve a borrador: se puede editar y hay que emitirla otra vez. Lo que ya le mandaste al
            cliente deja de coincidir.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            No
          </Button>
          <Button onClick={() => void submit()} disabled={busy || isOffline}>
            {busy && <Loader2 className="animate-spin" />}
            Sí, descongelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Anticipo (emitida) o abono a su venta (aprobada), D-8.4. */
export function QuotationPaymentDialog({ workspaceId, quotation, open, onClose }: DialogProps) {
  const { isOffline } = useNetworkStatus();
  const balance = Math.max(0, quotation.totalCents - quotation.paidCents);
  const [amount, setAmount] = useState((balance / 100).toFixed(2));
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [busy, setBusy] = useState(false);
  const cents = parsePesosInput(amount);
  const valid = cents !== null && !Number.isNaN(cents) && cents >= 1 && cents <= balance;
  const advance = quotation.status === "sent";

  async function submit() {
    if (!valid || cents === null) return;
    setBusy(true);
    try {
      await addQuotationPayment(workspaceId, quotation.id, cents, method);
      toast.success(`${advance ? "Anticipo" : "Abono"} de ${formatCents(cents)} registrado`);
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
          <DialogTitle>
            {advance ? "Anticipo a" : "Abonar a"} {quotation.folio}
          </DialogTitle>
          <DialogDescription>
            Falta <span className="font-mono">{formatCents(balance)}</span>.
            {advance ? " El anticipo pasa a la venta al aprobar." : " Se abona a su venta."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quotation-payment-amount">Monto</Label>
            <Input
              id="quotation-payment-amount"
              inputMode="decimal"
              className="font-mono"
              aria-invalid={!valid}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
          <MethodSelect value={method} onChange={setMethod} id="quotation-payment-method" />
        </div>
        <DialogFooter>
          <Button onClick={() => void submit()} disabled={busy || isOffline || !valid}>
            {busy && <Loader2 className="animate-spin" />}
            Registrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
