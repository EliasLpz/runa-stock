"use client";

import { Check, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SHIPPING_TRACKING_MAX } from "@/entities/storefront";
import { setTicketTracking } from "@/entities/ticket";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

/**
 * "Paquetería y guía" de un pedido con envío (Fase 18.4): opcional; el cliente la ve en su
 * seguimiento. La escribe quien vende en esa ubicación (también en reglas).
 */
export function ShippingTrackingField({
  workspaceId,
  ticketId,
  value,
  byName,
}: {
  workspaceId: string;
  ticketId: string;
  value: string | null;
  byName: string | null;
}) {
  const { isOffline } = useNetworkStatus();
  const [text, setText] = useState(value ?? "");
  const [busy, setBusy] = useState(false);
  const dirty = text.trim() !== (value ?? "");

  async function save() {
    setBusy(true);
    try {
      await setTicketTracking(workspaceId, ticketId, text, byName);
      toast.success(text.trim() ? "Guía guardada" : "Guía borrada");
    } catch {
      toast.error("No se pudo guardar la guía");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (dirty) void save();
      }}
    >
      <Input
        value={text}
        maxLength={SHIPPING_TRACKING_MAX}
        placeholder="Paquetería y guía"
        aria-label="Paquetería y guía"
        className="h-8 text-xs"
        onChange={(event) => setText(event.target.value)}
      />
      <Button
        type="submit"
        size="icon"
        variant="outline"
        className="size-8 shrink-0"
        aria-label="Guardar guía"
        disabled={!dirty || busy || isOffline}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Check />}
      </Button>
    </form>
  );
}
