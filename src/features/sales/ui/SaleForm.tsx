"use client";

import { Loader2, Receipt } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { CustomerSelect } from "@/entities/customer";
import { MethodSelect, type PaymentMethod } from "@/entities/sale";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { parsePesosInput } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { createSale } from "../api/sales";
import { useSellData } from "../lib/useSellData";
import { cartToLines, cartTotalCents, type CartLine } from "../model/cart";
import { CartEditor } from "./CartEditor";

/**
 * Venta normal (Fase 7): con cliente, varias líneas, nota y pago parcial; lo que no se cobra queda
 * por cobrar y se abona desde el detalle.
 */
export function SaleForm({
  customersHref,
  onSaved,
}: {
  customersHref: string;
  onSaved: (saleId: string) => void;
}) {
  const { isOffline } = useNetworkStatus();
  const { workspaceId, access, context, customers } = useSellData(true);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [paid, setPaid] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const payload = cartToLines(lines, context);
  const total = cartTotalCents(lines, context);
  const paidInput = parsePesosInput(paid);
  const paidCents = paidInput === null ? total : paidInput;
  const paidValid = !Number.isNaN(paidCents) && paidCents >= 0 && paidCents <= total;
  const ready = payload !== null && customerId !== null && paidValid;

  if (!access.canSell) {
    return (
      <p className="text-sm text-muted-foreground">Venden admin y ventas de la ubicación activa.</p>
    );
  }

  async function submit() {
    if (!payload || !customerId || !access.locationId || !paidValid) return;
    setBusy(true);
    try {
      const result = await createSale(workspaceId, {
        locationId: access.locationId,
        origin: "normal",
        customerId,
        lines: payload,
        paidCents,
        method,
        notes: notes.trim() || null,
      });
      toast.success(`${result.folio} registrada`);
      for (const warning of result.warnings) toast.warning(warning);
      onSaved(result.saleId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo registrar la venta");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <CustomerSelect
          customers={customers}
          value={customerId}
          onChange={setCustomerId}
          allowNone={false}
        />
        {customers.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No hay clientes en esta ubicación.{" "}
            <Link href={customersHref} className="underline">
              Da de alta uno
            </Link>{" "}
            o usa la venta rápida.
          </p>
        )}
      </div>
      <CartEditor context={context} lines={lines} onChange={setLines} atMain={access.atMain} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="sale-notes">Nota (opcional)</Label>
        <Textarea
          id="sale-notes"
          value={notes}
          maxLength={500}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sale-paid">Cobrado ahora</Label>
          <Input
            id="sale-paid"
            inputMode="decimal"
            className="font-mono"
            placeholder={(total / 100).toFixed(2)}
            aria-invalid={!paidValid}
            value={paid}
            onChange={(event) => setPaid(event.target.value)}
          />
        </div>
        <MethodSelect value={method} onChange={setMethod} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="flex flex-col text-sm text-muted-foreground">
          <span>
            Total <span className="font-mono text-lg text-foreground">{formatCents(total)}</span>
          </span>
          {paidValid && paidCents < total && (
            <span>
              Por cobrar{" "}
              <span className="font-mono text-foreground">{formatCents(total - paidCents)}</span>
            </span>
          )}
          {!paidValid && (
            <span className="text-destructive">Lo cobrado no puede pasar del total.</span>
          )}
        </div>
        <Button onClick={() => void submit()} disabled={busy || isOffline || !ready}>
          {busy ? <Loader2 className="animate-spin" /> : <Receipt />}
          Registrar venta
        </Button>
      </div>
    </div>
  );
}
