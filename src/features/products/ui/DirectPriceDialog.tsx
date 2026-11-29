"use client";

import { Loader2, Tag } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { setDirectPrice } from "@/entities/product-pricing";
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

/** Precio de venta directa para quien vende en la principal sin editar el catálogo (ventas). */
export function DirectPriceDialog({
  workspaceId,
  productId,
  currentCents,
}: {
  workspaceId: string;
  productId: string;
  currentCents: number | null;
}) {
  const uid = useCurrentUserId();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const parsed = parsePesosInput(value);
  const invalid = Number.isNaN(parsed);

  async function save() {
    if (invalid) return;
    setSaving(true);
    try {
      await setDirectPrice(workspaceId, productId, parsed, uid);
      toast.success("Precio actualizado");
      setOpen(false);
    } catch (error) {
      logger.firestoreError("DirectPriceDialog.save", error, {
        path: `workspaces/${workspaceId}/productPricing/${productId}`,
      });
      toast.error("No se pudo guardar el precio");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setValue(centsToInput(currentCents));
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Tag />
          Precio directo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Precio de venta directa</DialogTitle>
          <DialogDescription>
            En cuánto lo vende la bodega. Déjalo vacío para quitarlo.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="direct-price">Precio</Label>
          <Input
            id="direct-price"
            inputMode="decimal"
            className="font-mono"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-invalid={invalid}
          />
          {invalid && <p className="text-xs text-destructive">Precio inválido (ej. 1250.50)</p>}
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
