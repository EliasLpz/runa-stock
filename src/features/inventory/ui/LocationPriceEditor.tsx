"use client";

import { Check, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS, type Condition } from "@/entities/inventory";
import { setLocationPrice } from "@/entities/product-pricing";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

/**
 * Precio de venta del punto para un producto en una condición (Ajustes 5; por condición desde la
 * sexta tanda), con la ganancia en vivo contra lo que pagó a la bodega. Se escribe y se aplica;
 * vacío vuelve al de respaldo (el de la buena, o el público). Es el que usa por defecto su venta;
 * el de la buena es además el de su tienda.
 */
export function LocationPriceEditor({
  workspaceId,
  locationId,
  productId,
  productName,
  condition = "good",
  priceCents,
  fallbackCents,
  fallbackLabel = "el precio público",
  paidCents,
  qty,
  canEdit,
  actorUid,
  actorName,
}: {
  workspaceId: string;
  locationId: string;
  productId: string;
  productName: string;
  condition?: Condition;
  /** El que tiene fijado; `null` = usa el de respaldo. */
  priceCents: number | null;
  /** El que aplica sin precio propio: el de la buena en el punto, o el público. */
  fallbackCents: number | null;
  /** Cómo se nombra el de respaldo en el aviso ("el precio público"). */
  fallbackLabel?: string;
  /** Lo que pagó en su última asignación recibida. */
  paidCents: number | null;
  qty: number;
  canEdit: boolean;
  actorUid: string;
  actorName: string | null;
}) {
  const { isOffline } = useNetworkStatus();
  const saved = centsToInput(priceCents);
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const parsed = draft.trim() ? parsePesosInput(draft) : null;
  const invalid = parsed !== null && Number.isNaN(parsed);
  const effective = invalid ? null : (parsed ?? fallbackCents);
  const label =
    condition === "good" ? productName : `${productName} (${CONDITION_LABELS[condition]})`;
  const dirty = draft.trim() !== saved.trim();
  const perPiece = effective !== null && paidCents !== null ? effective - paidCents : null;

  async function apply() {
    if (invalid || !dirty) return;
    setBusy(true);
    try {
      await setLocationPrice({
        workspaceId,
        locationId,
        productId,
        condition,
        priceCents: parsed,
        actorUid,
        actorName,
      });
      setDraft(centsToInput(parsed));
      toast.success(
        parsed === null
          ? `${label}: vuelve a ${fallbackLabel}`
          : `${label}: ahora a ${formatCents(parsed)}`,
      );
    } catch {
      toast.error("No se pudo guardar el precio");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {canEdit ? (
        <form
          className="flex items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            void apply();
          }}
        >
          <Input
            inputMode="decimal"
            className="h-8 w-24 text-right font-mono"
            placeholder={centsToInput(fallbackCents) || "0.00"}
            aria-label={`Tu precio de ${label}`}
            aria-invalid={invalid}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button
            type="submit"
            size="sm"
            variant={dirty ? "default" : "ghost"}
            className={cn("h-8", !dirty && "invisible")}
            disabled={busy || isOffline || invalid || !dirty}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Check />}
            Aplicar
          </Button>
        </form>
      ) : (
        <span className="font-mono text-sm text-foreground">
          {effective !== null ? formatCents(effective) : "Sin precio"}
        </span>
      )}
      <span
        className={cn(
          "text-xs",
          perPiece !== null && perPiece < 0 ? "text-destructive" : "text-muted-foreground",
        )}
        aria-live="polite"
      >
        {perPiece === null ? (
          paidCents === null ? (
            "Sin precio de compra"
          ) : (
            "Ponle precio"
          )
        ) : (
          <>
            {perPiece < 0 ? "Pierdes" : "Ganas"}{" "}
            <span className="font-mono">{formatCents(Math.abs(perPiece))}</span> c/u
            {qty > 1 && (
              <>
                {" "}
                · <span className="font-mono">
                  {formatCents(Math.abs(perPiece) * qty)}
                </span> las <span className="font-mono">{qty}</span>
              </>
            )}
          </>
        )}
      </span>
    </div>
  );
}
