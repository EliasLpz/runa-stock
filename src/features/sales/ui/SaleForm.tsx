"use client";

import { Loader2, Receipt, Smartphone } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  MethodSelect,
  methodTakesReference,
  PaymentReferenceField,
  type ManualPaymentMethod,
} from "@/entities/sale";
import { ticketCode, ticketLineName, useTicket } from "@/entities/ticket";
import { MIN_ONLINE_CENTS } from "@/entities/payment";
import { CustomerPicker } from "@/features/customers";
import {
  requestTerminalChargeOnOpen,
  useTerminalChargeAvailable,
} from "@/features/online-payments";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { createSale } from "../api/sales";
import { useSellData } from "../lib/useSellData";
import {
  addProduct,
  cartToLines,
  cartTotalCents,
  repriceLines,
  type CartLine,
} from "../model/cart";
import { CartEditor } from "./CartEditor";

/**
 * Venta normal (Fase 7): con cliente, varias líneas, nota y pago parcial; lo que no se cobra queda
 * por cobrar y se abona desde el detalle.
 */
export function SaleForm({
  onSaved,
  ticketId = null,
  deliverTicket = false,
}: {
  onSaved: (saleId: string) => void;
  /** Venta de un ticket de la tienda (D-12.3): se liga y se sugieren sus líneas. */
  ticketId?: string | null;
  /** Además entrega el ticket con esta venta. */
  deliverTicket?: boolean;
}) {
  const { isOffline } = useNetworkStatus();
  const { workspaceId, access, context, customers, isLoading } = useSellData(true);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState<string | null>(null);
  // Cliente preferente (Fase 27): en la principal se le sugiere el precio preferente.
  const preferredOf = (id: string | null) =>
    access.atMain && Boolean(customers.find((customer) => customer.id === id)?.preferred);
  const preferred = preferredOf(customerId);
  function chooseCustomer(id: string | null) {
    setCustomerId(id);
    setLines((current) => repriceLines(current, context, preferredOf(id)));
  }
  const [method, setMethod] = useState<ManualPaymentMethod>("cash");
  const [paid, setPaid] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<"sale" | "terminal" | null>(null);
  // Fase 21 (D-21.7): con terminal en la ubicación, se registra y se cobra en ella.
  const terminal = useTerminalChargeAvailable(workspaceId, access.locationId);
  const { ticket } = useTicket(ticketId ? workspaceId : null, ticketId);
  // Envío del pedido (Fase 18.4): lo propone el ticket y quien vende lo ajusta (con "se cobra
  // aparte", aquí se pone lo que se acordó). Va como línea "Envío", fuera de la utilidad.
  const [shipping, setShipping] = useState<string | null>(null);
  const linkable =
    ticket !== null &&
    !ticket.saleId &&
    !ticket.quotationId &&
    ticket.status !== "cancelled" &&
    ticket.locationId === access.locationId;

  /** Carga lo que pidió el ticket (lo que haya aquí) con el precio de vitrina. */
  function loadTicket() {
    if (!ticket) return;
    let next = lines;
    const missing: string[] = [];
    for (const line of ticket.lines) {
      for (let piece = 0; piece < line.qty; piece += 1) {
        const result = addProduct(next, context, line.productId, line.condition ?? undefined);
        if (result.error) {
          missing.push(ticketLineName(line));
          break;
        }
        next = result.lines;
      }
      if (line.priceCents !== null) {
        next = next.map((cartLine) =>
          cartLine.productId === line.productId &&
          (line.condition === null || cartLine.condition === line.condition)
            ? { ...cartLine, price: centsToInput(line.priceCents) }
            : cartLine,
        );
      }
    }
    setLines(next);
    if (missing.length > 0) {
      toast.warning(`No alcanzó aquí: ${[...new Set(missing)].join(", ")}`);
    }
  }

  const payload = cartToLines(lines, context);
  const delivery = linkable && ticket?.fulfillment?.method === "delivery";
  const shippingText = shipping ?? centsToInput(ticket?.fulfillment?.feeCents ?? null);
  const shippingInput = delivery ? parsePesosInput(shippingText) : null;
  const shippingCents = shippingInput === null || Number.isNaN(shippingInput) ? 0 : shippingInput;
  const shippingValid = shippingInput === null || !Number.isNaN(shippingInput);
  const total = cartTotalCents(lines, context) + shippingCents;
  const paidInput = parsePesosInput(paid);
  const paidCents = paidInput === null ? total : paidInput;
  const paidValid = !Number.isNaN(paidCents) && paidCents >= 0 && paidCents <= total;
  const ready = payload !== null && customerId !== null && paidValid && shippingValid;

  if (!access.canSell) {
    return (
      <p className="text-sm text-muted-foreground">Venden admin y ventas de la ubicación activa.</p>
    );
  }

  async function submit(viaTerminal = false) {
    if (!payload || !customerId || !access.locationId || !paidValid) return;
    setBusy(viaTerminal ? "terminal" : "sale");
    // Con terminal, la venta nace sin cobro y el pago lo asienta la terminal.
    const charged = viaTerminal ? 0 : paidCents;
    try {
      const result = await createSale(workspaceId, {
        locationId: access.locationId,
        origin: "normal",
        customerId,
        lines: payload,
        paidCents: charged,
        method: viaTerminal ? "card" : method,
        reference: charged > 0 && methodTakesReference(method) ? reference : null,
        notes: notes.trim() || null,
        ...(linkable && ticket
          ? {
              ticketId: ticket.id,
              ...(deliverTicket ? { deliverTicket: true } : {}),
              ...(shippingCents > 0 ? { shippingCents } : {}),
            }
          : {}),
      });
      toast.success(
        linkable && ticket && deliverTicket
          ? `${result.folio} registrada y ${ticketCode(ticket.id)} entregado`
          : `${result.folio} registrada`,
      );
      for (const warning of result.warnings) toast.warning(warning);
      if (viaTerminal) requestTerminalChargeOnOpen(result.saleId);
      onSaved(result.saleId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo registrar la venta");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {ticket && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted p-3 text-sm">
          <span className="text-foreground">
            Ticket <span className="font-mono">{ticketCode(ticket.id)}</span> ·{" "}
            {ticket.customerName}
            {linkable && deliverTicket && (
              <span className="block text-xs text-muted-foreground">
                Al registrar la venta, el ticket queda entregado.
              </span>
            )}
            {!linkable && (
              <span className="block text-xs text-muted-foreground">
                {ticket.saleId
                  ? "Ya tiene su venta registrada."
                  : ticket.quotationId
                    ? "Va con su cotización: la venta sale al aprobarla."
                    : "Es de otra ubicación o se canceló."}
              </span>
            )}
          </span>
          {linkable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadTicket}
              disabled={isLoading}
            >
              Cargar sus productos
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <CustomerPicker
          workspaceId={workspaceId}
          locationId={access.locationId ?? "main"}
          locationName={access.locationName}
          customers={customers}
          value={customerId}
          onChange={chooseCustomer}
          allowNone={false}
        />
      </div>
      <CartEditor
        context={context}
        lines={lines}
        onChange={setLines}
        atMain={access.atMain}
        preferred={preferred}
      />
      {delivery && (
        <div className="flex max-w-xs flex-col gap-1.5">
          <Label htmlFor="sale-shipping">Envío</Label>
          <Input
            id="sale-shipping"
            inputMode="decimal"
            className="font-mono"
            placeholder="0.00"
            aria-invalid={!shippingValid}
            value={shippingText}
            onChange={(event) => setShipping(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            {ticket?.fulfillment?.costMode === "separate"
              ? "La tienda dijo que el envío se arregla aparte: pon lo que acordaron."
              : "El que vio el cliente al pedir."}{" "}
            Va en la venta como línea aparte y no cuenta en la utilidad.
          </p>
        </div>
      )}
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
      {paidCents > 0 && (
        <PaymentReferenceField
          method={method}
          value={reference}
          onChange={setReference}
          id="sale-reference"
        />
      )}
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
        <div className="flex flex-wrap gap-2">
          {terminal && total >= MIN_ONLINE_CENTS && (
            <Button
              variant="outline"
              onClick={() => void submit(true)}
              disabled={busy !== null || isOffline || !ready}
              title={`Registra la venta sin cobro y manda ${formatCents(total)} a ${terminal.label ?? "la terminal"}`}
            >
              {busy === "terminal" ? <Loader2 className="animate-spin" /> : <Smartphone />}
              Registrar y cobrar con terminal
            </Button>
          )}
          <Button onClick={() => void submit()} disabled={busy !== null || isOffline || !ready}>
            {busy === "sale" ? <Loader2 className="animate-spin" /> : <Receipt />}
            Registrar venta
          </Button>
        </div>
      </div>
    </div>
  );
}
