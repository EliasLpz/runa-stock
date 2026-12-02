"use client";

import { Loader2, Save } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  COLLECT_AT,
  COLLECT_AT_LABELS,
  MAX_MIN_ORDER_CENTS,
  MIN_ONLINE_CENTS,
  type CollectAt,
  type PaymentAccount,
} from "@/entities/payment";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { savePaymentSettings } from "../api/online-payments";

const COLLECT_AT_HELP: Record<CollectAt, string> = {
  on_confirm:
    "El cliente pide sin pagar. Tú revisas existencia, vendes o cotizas y le mandas el enlace con «Cobrar en línea». Lo recomendable si tu inventario aún no es exacto.",
  on_order:
    "El cliente paga en la tienda al mandar su pedido. La venta se hace sola al aprobarse el pago y descuenta la existencia. Si algo ya no hay, reembolsas desde tu cuenta.",
};

/**
 * "¿Cuándo se cobra?" (Fase 18.5, §5) y la casilla de OXXO y efectivo (D-P9). El cambio vale para
 * los pedidos nuevos; los que ya están siguen su camino.
 */
export function CollectSettings({
  workspaceId,
  locationId,
  account,
}: {
  workspaceId: string;
  locationId: string;
  account: PaymentAccount;
}) {
  const { isOffline } = useNetworkStatus();
  const [collectAt, setCollectAt] = useState<CollectAt>(account.collectAt);
  const [acceptDelayed, setAcceptDelayed] = useState(account.acceptDelayed);
  const [minText, setMinText] = useState(centsToInput(account.minOrderCents));
  const [busy, setBusy] = useState(false);
  // Vacío = el piso de Mercado Pago ($10).
  const minInput = parsePesosInput(minText);
  const minError =
    minInput === null
      ? null
      : Number.isNaN(minInput)
        ? "Escribe una cantidad, por ejemplo 100"
        : minInput < MIN_ONLINE_CENTS
          ? `No puede ser menor a ${formatCents(MIN_ONLINE_CENTS)} (lo mínimo de Mercado Pago)`
          : minInput > MAX_MIN_ORDER_CENTS
            ? "Es demasiado alto"
            : null;
  const minOrderCents = minError || minInput === null ? null : minInput;
  const dirty =
    collectAt !== account.collectAt ||
    acceptDelayed !== account.acceptDelayed ||
    minOrderCents !== account.minOrderCents;

  async function save() {
    if (minError) return;
    setBusy(true);
    try {
      await savePaymentSettings({
        workspaceId,
        locationId,
        collectAt,
        acceptDelayed,
        minOrderCents,
      });
      toast.success("Cobro guardado");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="flex flex-col gap-3 border-t border-border pt-3">
      <legend className="mb-2 text-sm font-medium text-foreground">¿Cuándo se cobra?</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {COLLECT_AT.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={collectAt === option}
            onClick={() => setCollectAt(option)}
            className={cn(
              "flex flex-col gap-1 rounded-lg border border-border p-3 text-left transition-colors",
              collectAt === option && "border-primary bg-primary/10",
            )}
          >
            <span className="text-sm font-medium text-foreground">{COLLECT_AT_LABELS[option]}</span>
            <span className="text-xs text-muted-foreground">{COLLECT_AT_HELP[option]}</span>
          </button>
        ))}
      </div>
      {collectAt === "on_order" && (
        <div className="flex max-w-xs flex-col gap-1.5">
          <Label htmlFor="min-order">Pedido mínimo para pagar en línea</Label>
          <Input
            id="min-order"
            inputMode="decimal"
            className="font-mono"
            placeholder={centsToInput(MIN_ONLINE_CENTS)}
            aria-invalid={Boolean(minError)}
            value={minText}
            onChange={(event) => setMinText(event.target.value)}
          />
          <p className={minError ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
            {minError ??
              `En productos, sin contar el envío. Vacío = ${formatCents(MIN_ONLINE_CENTS)}, lo mínimo que cobra Mercado Pago. Un pedido más chico no se puede pagar en la tienda.`}
          </p>
        </div>
      )}
      {collectAt === "on_order" && (
        <div className="flex items-start gap-2">
          <Checkbox
            id="accept-delayed"
            checked={acceptDelayed}
            onCheckedChange={(value) => setAcceptDelayed(value === true)}
          />
          <div className="flex flex-col gap-0.5">
            <Label htmlFor="accept-delayed">Aceptar OXXO y efectivo</Label>
            <p className="text-xs text-muted-foreground">
              Tardan hasta 3 días. El pedido queda «Esperando pago» y en ese tiempo la existencia no
              se aparta: alguien más puede comprar lo mismo. Si la ficha vence, se cancela solo.
            </p>
          </div>
        </div>
      )}
      <Button
        size="sm"
        className="self-start"
        onClick={() => void save()}
        disabled={!dirty || busy || isOffline || Boolean(minError)}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Save />}
        Guardar
      </Button>
    </fieldset>
  );
}
