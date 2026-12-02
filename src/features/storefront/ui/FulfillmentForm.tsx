"use client";

import { Loader2, Save, Store, Truck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  fulfillmentInputSchema,
  SHIPPING_COST_MODE_LABELS,
  SHIPPING_COST_MODES,
  type Fulfillment,
  type ShippingCostMode,
} from "@/entities/storefront";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Switch } from "@/shared/ui/switch";
import { saveFulfillment } from "../api/storefront";

function money(raw: string): number | null {
  const value = parsePesosInput(raw);
  return value === null || Number.isNaN(value) ? null : value;
}

/**
 * Ajustes → Entrega (Fase 18.4, D-P10): "Recoger en tienda" y "Envío" con su costo. El cliente
 * elige al pedir y el servidor calcula el envío con esto (nunca con lo que mande el navegador).
 * Sirve igual con trato directo, datos de pago o cobro en línea.
 */
export function FulfillmentForm({
  workspaceId,
  locationId,
  fulfillment,
}: {
  workspaceId: string;
  locationId: string;
  fulfillment: Fulfillment;
}) {
  const { isOffline } = useNetworkStatus();
  const [pickup, setPickup] = useState(fulfillment.pickup.enabled);
  const [pickupNote, setPickupNote] = useState(fulfillment.pickup.note ?? "");
  const [delivery, setDelivery] = useState(fulfillment.delivery.enabled);
  const [coverage, setCoverage] = useState(fulfillment.delivery.coverageNote ?? "");
  const [costMode, setCostMode] = useState<ShippingCostMode>(fulfillment.delivery.costMode);
  const [fee, setFee] = useState(centsToInput(fulfillment.delivery.feeCents));
  const [freeOver, setFreeOver] = useState(centsToInput(fulfillment.delivery.freeOverCents));
  const [deliveryNote, setDeliveryNote] = useState(fulfillment.delivery.note ?? "");
  const [busy, setBusy] = useState(false);

  const parsed = fulfillmentInputSchema.safeParse({
    locationId,
    pickup: { enabled: pickup, note: pickupNote },
    delivery: {
      enabled: delivery,
      coverageNote: coverage,
      costMode,
      feeCents: money(fee),
      freeOverCents: money(freeOver),
      note: deliveryNote,
    },
  });
  const error = parsed.success ? null : (parsed.error.issues[0]?.message ?? "Revisa los datos");
  const feeCents = money(fee);
  const freeOverCents = money(freeOver);

  async function submit() {
    if (!parsed.success) return;
    setBusy(true);
    try {
      await saveFulfillment(workspaceId, parsed.data);
      toast.success("Entrega guardada");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "No se pudo guardar la entrega");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <Store className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
            <div className="flex flex-col">
              <span className="font-medium text-foreground">Recoger en tienda</span>
              <span className="text-sm text-muted-foreground">
                El cliente pasa por su pedido cuando esté listo.
              </span>
            </div>
          </div>
          <Switch checked={pickup} onCheckedChange={setPickup} aria-label="Recoger en tienda" />
        </div>
        {pickup && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pickup-note">Nota para el cliente (opcional)</Label>
            <Input
              id="pickup-note"
              value={pickupNote}
              maxLength={200}
              placeholder="Horario: lunes a sábado de 10 a 7"
              onChange={(event) => setPickupNote(event.target.value)}
            />
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <Truck className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
            <div className="flex flex-col">
              <span className="font-medium text-foreground">Envío a domicilio</span>
              <span className="text-sm text-muted-foreground">
                El cliente deja su dirección. La entrega es responsabilidad de esta ubicación.
              </span>
            </div>
          </div>
          <Switch checked={delivery} onCheckedChange={setDelivery} aria-label="Envío a domicilio" />
        </div>
        {delivery && (
          <div className="flex flex-col gap-3 border-t border-border pt-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="delivery-coverage">¿A dónde envías? (opcional)</Label>
              <Input
                id="delivery-coverage"
                value={coverage}
                maxLength={200}
                placeholder="Sólo zona metropolitana de Monterrey"
                onChange={(event) => setCoverage(event.target.value)}
              />
            </div>
            <div className="flex max-w-sm flex-col gap-1.5">
              <Label htmlFor="delivery-cost-mode">Costo del envío</Label>
              <Select
                value={costMode}
                onValueChange={(value) => setCostMode(value as ShippingCostMode)}
              >
                <SelectTrigger id="delivery-cost-mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SHIPPING_COST_MODES.map((mode) => (
                    <SelectItem key={mode} value={mode}>
                      {SHIPPING_COST_MODE_LABELS[mode]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {costMode !== "separate" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="delivery-fee">Costo</Label>
                  <Input
                    id="delivery-fee"
                    inputMode="decimal"
                    className="font-mono"
                    value={fee}
                    placeholder="99.00"
                    onChange={(event) => setFee(event.target.value)}
                  />
                </div>
                {costMode === "free_over" && (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="delivery-free-over">Gratis desde</Label>
                    <Input
                      id="delivery-free-over"
                      inputMode="decimal"
                      className="font-mono"
                      value={freeOver}
                      placeholder="1500.00"
                      onChange={(event) => setFreeOver(event.target.value)}
                    />
                  </div>
                )}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {costMode === "separate"
                ? "La tienda dice que el envío se arregla aparte; tú lo sumas a la venta cuando lo sepas. Con cobro al pedir, en línea se cobran sólo los productos."
                : costMode === "free_over" && feeCents !== null && freeOverCents !== null
                  ? `Pedidos de menos de ${formatCents(freeOverCents)} pagan ${formatCents(feeCents)} de envío; desde ahí, gratis.`
                  : feeCents !== null
                    ? `Cada pedido con envío suma ${formatCents(feeCents)}.`
                    : "Escribe cuánto cuesta el envío."}{" "}
              El envío va en la venta como línea aparte y no cuenta en la utilidad por producto.
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="delivery-note">Nota para el cliente (opcional)</Label>
              <Input
                id="delivery-note"
                value={deliveryNote}
                maxLength={200}
                placeholder="Entregamos de 1 a 3 días hábiles"
                onChange={(event) => setDeliveryNote(event.target.value)}
              />
            </div>
          </div>
        )}
      </section>

      <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
        {error && <p className="text-xs text-destructive">{error}</p>}
        <Button onClick={() => void submit()} disabled={busy || isOffline || error !== null}>
          {busy ? <Loader2 className="animate-spin" /> : <Save />}
          Guardar entrega
        </Button>
      </div>
    </div>
  );
}
