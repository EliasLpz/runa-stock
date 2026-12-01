"use client";

import { HandCoins, Loader2, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  methodTakesReference,
  PAYMENT_METHOD_LABELS,
  type ManualPaymentMethod,
  type PaymentMethod,
  type SalePayment,
} from "../model/schema";
import { MethodSelect } from "./MethodSelect";
import { PaymentReferenceField } from "./PaymentReferenceField";

function dateTime(ms: number) {
  return new Date(ms).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Liquidación de una venta o de una cotización (Ajustes 8, `QuotationPaymentsCard` de Runa Forge):
 * total, pagado y saldo arriba; la tabla de pagos con quién los registró, y "Registrar un pago"
 * ahí mismo, con el botón que llena el saldo exacto (el cobro que cierra la cuenta es el más
 * frecuente y el que más se tecleaba mal).
 *
 * El pago lo asienta el servidor (mueve dinero): esta tarjeta sólo lo pide con `onRecord`. Los
 * pagos no se borran desde aquí; un error se corrige cancelando la venta.
 */
export function SettlementCard({
  totalCents,
  paidCents,
  payments,
  canRecord,
  onRecord,
  recordLabel = "Registrar un pago",
  note,
  className,
}: {
  totalCents: number;
  paidCents: number;
  payments: SalePayment[];
  /** Quien puede cobrar y la cuenta sigue abierta. */
  canRecord: boolean;
  /** `reference`: folio de la terminal o del banco (Fase 17), `null` si no se capturó. */
  onRecord: (
    amountCents: number,
    method: ManualPaymentMethod,
    reference: string | null,
  ) => Promise<void>;
  recordLabel?: string;
  /** Una línea bajo el formulario (p. ej. "El anticipo pasa a la venta al aprobar"). */
  note?: string;
  className?: string;
}) {
  const { isOffline } = useNetworkStatus();
  const balance = Math.max(0, totalCents - paidCents);
  const settled = balance === 0;
  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<ManualPaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const cents = parsePesosInput(amount);
  const valid = cents !== null && !Number.isNaN(cents) && cents >= 1 && cents <= balance;

  function close() {
    setAdding(false);
    setAmount("");
    setMethod("cash");
    setReference("");
  }

  async function submit() {
    if (!valid || cents === null) return;
    setBusy(true);
    try {
      const trimmed = reference.trim();
      await onRecord(cents, method, methodTakesReference(method) && trimmed ? trimmed : null);
      toast.success(`Pago de ${formatCents(cents)} registrado`);
      close();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo registrar el pago");
    } finally {
      setBusy(false);
    }
  }

  const byMethod = payments.reduce<Partial<Record<PaymentMethod, number>>>((sum, payment) => {
    sum[payment.method] = (sum[payment.method] ?? 0) + payment.amountCents;
    return sum;
  }, {});

  return (
    <section
      className={cn("flex flex-col gap-4 rounded-xl border border-border bg-card p-4", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
          <HandCoins className="size-4 text-primary-text" aria-hidden />
          Liquidación
        </h2>
        <Badge variant={settled ? "secondary" : "outline"}>
          {settled ? "Liquidada" : "Con saldo"}
        </Badge>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Tile label="Total" cents={totalCents} />
        <Tile label="Pagado" cents={paidCents} />
        <Tile label="Saldo" cents={balance} tone={settled ? "muted" : "primary"} />
      </div>

      {settled && payments.length > 0 && (
        <p className="rounded-lg border border-border bg-muted/50 px-3 py-2 font-mono text-xs text-muted-foreground">
          {(Object.keys(byMethod) as PaymentMethod[])
            .map((key) => `${PAYMENT_METHOD_LABELS[key]} ${formatCents(byMethod[key] ?? 0)}`)
            .join(" · ")}
        </p>
      )}

      {payments.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no hay pagos.</p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Fecha</th>
                <th className="px-3 py-2 text-left font-medium">Método</th>
                <th className="px-3 py-2 text-left font-medium max-sm:hidden">Registró</th>
                <th className="px-3 py-2 text-right font-medium">Monto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payments.map((payment, index) => (
                <tr key={`${payment.at}-${index}`}>
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                    {dateTime(payment.at)}
                  </td>
                  <td className="px-3 py-2 text-foreground">
                    {PAYMENT_METHOD_LABELS[payment.method]}
                    {payment.reference && (
                      <span className="block font-mono text-xs break-all text-muted-foreground">
                        Ref. {payment.reference}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground max-sm:hidden">
                    {payment.byName ?? "—"}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-foreground">
                    {formatCents(payment.amountCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canRecord &&
        !settled &&
        (adding ? (
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/40 p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <Label htmlFor="settlement-amount">Monto</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-auto px-1.5 py-0.5 text-xs text-primary-text"
                    onClick={() => setAmount(centsToInput(balance))}
                  >
                    Liquidar {formatCents(balance)}
                  </Button>
                </div>
                <Input
                  id="settlement-amount"
                  inputMode="decimal"
                  className="font-mono"
                  placeholder={centsToInput(balance)}
                  aria-invalid={amount !== "" && !valid}
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </div>
              <MethodSelect value={method} onChange={setMethod} id="settlement-method" />
            </div>
            <PaymentReferenceField
              method={method}
              value={reference}
              onChange={setReference}
              id="settlement-reference"
            />
            {note && <p className="text-xs text-muted-foreground">{note}</p>}
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => void submit()}
                disabled={busy || isOffline || !valid}
              >
                {busy && <Loader2 className="animate-spin" />}
                Registrar pago
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={close} disabled={busy}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => setAdding(true)}
          >
            <Plus />
            {recordLabel}
          </Button>
        ))}
    </section>
  );
}

function Tile({
  label,
  cents,
  tone = "default",
}: {
  label: string;
  cents: number;
  tone?: "default" | "primary" | "muted";
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-background/50 px-3 py-2.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={cn(
          "font-mono text-sm font-semibold",
          tone === "primary" && "text-primary-text",
          tone === "muted" && "text-muted-foreground",
          tone === "default" && "text-foreground",
        )}
      >
        {formatCents(cents)}
      </span>
    </div>
  );
}
