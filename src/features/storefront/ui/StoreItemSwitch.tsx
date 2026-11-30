"use client";

import { useState } from "react";
import { toast } from "sonner";
import { setStorefrontItems } from "@/entities/storefront";
import { Badge } from "@/shared/ui/badge";
import { Switch } from "@/shared/ui/switch";

/**
 * "En línea" de un producto en la tienda de una ubicación (séptima tanda: cada lugar en su
 * pantalla). Cambia al tocarlo y se regresa si el servidor lo rechaza.
 */
export function StoreItemSwitch({
  workspaceId,
  locationId,
  productId,
  productName,
  published,
  canEdit,
}: {
  workspaceId: string;
  locationId: string;
  productId: string;
  productName: string;
  published: boolean;
  canEdit: boolean;
}) {
  // Lo pedido vale mientras la suscripción no traiga el cambio (`base` es lo que había al pedir).
  const [pending, setPending] = useState<{ value: boolean; base: boolean } | null>(null);
  const waiting = pending !== null && pending.base === published;
  const checked = waiting ? pending.value : published;
  const [busy, setBusy] = useState(false);
  if (!canEdit) return <Badge variant="outline">{published ? "Sí" : "Oculto"}</Badge>;

  async function change(next: boolean) {
    setPending({ value: next, base: published });
    setBusy(true);
    try {
      await setStorefrontItems(workspaceId, locationId, [productId], next);
    } catch (error) {
      setPending(null);
      toast.error(error instanceof Error ? error.message : "No se pudo cambiar la tienda en línea");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Switch
      checked={checked}
      disabled={busy}
      onCheckedChange={(next) => void change(next)}
      aria-label={`Vender ${productName} en línea`}
    />
  );
}
