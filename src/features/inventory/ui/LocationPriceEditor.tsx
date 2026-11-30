"use client";

import { Check, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { setLocationPrice } from "@/entities/product-pricing";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

/**
 * Precio de venta del punto para un producto (Ajustes 5), con la ganancia en vivo contra lo que
 * pagó a la bodega. Se escribe y se aplica; vacío vuelve al público del catálogo. Ese precio es el
 * que usan por defecto su venta y su tienda.
 */
export function LocationPriceEditor({
  workspaceId,
  locationId,
  productId,
  productName,
  priceCents,
  publicPriceCents,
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
  /** El que tiene fijado; `null` = usa el público. */
  priceCents: number | null;
  publicPriceCents: number | null;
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
  const effective = invalid ? null : (parsed ?? publicPriceCents);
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
        priceCents: parsed,
        actorUid,
        actorName,
      });
      setDraft(centsToInput(parsed));
      toast.success(
        parsed === null
          ? `${productName}: vuelve al precio público`
          : `${productName}: ahora a ${formatCents(parsed)}`,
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
            placeholder={centsToInput(publicPriceCents) || "0.00"}
            aria-label={`Tu precio de ${productName}`}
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
