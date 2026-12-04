"use client";

import { Loader2, Tag } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { setPriceTiers, type PriceTiers } from "@/entities/product-pricing";
import { useCurrentUserId } from "@/entities/session";
import { logger } from "@/shared/lib/logger";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { tiersFromInput } from "../api/save-product";

/**
 * Precio preferente y de mayoreo (Fase 27) para quien vende en la principal sin editar el
 * catálogo (ventas). Antes sólo era el "precio de venta directa".
 */
export function PriceTiersDialog({
  workspaceId,
  productId,
  current,
}: {
  workspaceId: string;
  productId: string;
  current: PriceTiers;
}) {
  const uid = useCurrentUserId();
  const [open, setOpen] = useState(false);
  const [preferred, setPreferred] = useState("");
  const [wholesale, setWholesale] = useState("");
  const [minQty, setMinQty] = useState("");
  const [saving, setSaving] = useState(false);
  const badPrice = (value: string) => Number.isNaN(parsePesosInput(value));
  const qty = minQty.trim();
  const badQty = qty !== "" && !(/^\d+$/.test(qty) && Number(qty) >= 2);
  const incomplete = (wholesale.trim() === "") !== (qty === "");
  const invalid = badPrice(preferred) || badPrice(wholesale) || badQty || incomplete;

  async function save() {
    if (invalid) return;
    setSaving(true);
    try {
      await setPriceTiers(
        workspaceId,
        productId,
        tiersFromInput({ directPrice: preferred, wholesalePrice: wholesale, wholesaleMinQty: qty }),
        uid,
      );
      toast.success("Precios actualizados");
      setOpen(false);
    } catch (error) {
      logger.firestoreError("PriceTiersDialog.save", error, {
        path: `workspaces/${workspaceId}/productPricing/${productId}`,
      });
      toast.error("No se pudieron guardar los precios");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setPreferred(centsToInput(current.preferredCents));
          setWholesale(centsToInput(current.wholesaleCents));
          setMinQty(current.wholesaleMinQty === null ? "" : String(current.wholesaleMinQty));
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Tag />
          Preferente y mayoreo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Precio preferente y de mayoreo</DialogTitle>
          <DialogDescription>
            Sólo los ve la bodega principal. Deja un campo vacío para quitarlo.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tier-preferred">Precio preferente</Label>
            <Input
              id="tier-preferred"
              inputMode="decimal"
              className="font-mono"
              value={preferred}
              onChange={(event) => setPreferred(event.target.value)}
              aria-invalid={badPrice(preferred)}
            />
            <p className="text-xs text-muted-foreground">
              Para los clientes que marques como preferentes.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tier-wholesale">Precio mayoreo</Label>
              <Input
                id="tier-wholesale"
                inputMode="decimal"
                className="font-mono"
                value={wholesale}
                onChange={(event) => setWholesale(event.target.value)}
                aria-invalid={badPrice(wholesale)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tier-min-qty">Desde (piezas)</Label>
              <Input
                id="tier-min-qty"
                inputMode="numeric"
                placeholder="Ej. 3"
                className="font-mono"
                value={minQty}
                onChange={(event) => setMinQty(event.target.value)}
                aria-invalid={badQty}
              />
            </div>
          </div>
          {invalid && (
            <p className="text-xs text-destructive">
              {incomplete
                ? "El mayoreo lleva precio y desde cuántas piezas."
                : badQty
                  ? "El mayoreo empieza desde 2 piezas."
                  : "Precio inválido (ej. 1250.50)"}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button onClick={() => void save()} disabled={saving || invalid}>
            {saving && <Loader2 className="animate-spin" />}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
