"use client";

import { BellRing, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DEFAULT_LOW_STOCK_MIN, MAX_LOW_STOCK_MIN } from "@/entities/inventory";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { saveLowStockMinimum } from "../api/inventory";

/**
 * Mínimo de existencias de un producto en la ubicación (Fase 24, D-24.1), junto a sus piezas en
 * Existencias. Al llegar a él (buen estado + con detalle) avisa por push y en el correo del día.
 * Vacío vuelve al de siempre; 0 no avisa.
 */
export function LowStockMinimumEditor({
  workspaceId,
  locationId,
  productId,
  productName,
  min,
  canEdit,
}: {
  workspaceId: string;
  locationId: string;
  productId: string;
  productName: string;
  /** El propio; `undefined` = usa el de siempre. */
  min: number | undefined;
  canEdit: boolean;
}) {
  const { isOffline } = useNetworkStatus();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(min === undefined ? "" : String(min));
  const [busy, setBusy] = useState(false);
  const effective = min ?? DEFAULT_LOW_STOCK_MIN;
  const parsed = draft.trim() === "" ? null : Number(draft);
  const invalid =
    parsed !== null && (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_LOW_STOCK_MIN);
  const label = effective === 0 ? "Sin aviso" : `Mín. ${effective}`;

  async function save() {
    if (invalid) return;
    setBusy(true);
    try {
      await saveLowStockMinimum({ workspaceId, locationId, productId, min: parsed });
      toast.success(
        parsed === 0
          ? `No se avisará de ${productName}`
          : `Se avisa cuando ${productName} llegue a ${parsed ?? DEFAULT_LOW_STOCK_MIN}`,
      );
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el mínimo");
    } finally {
      setBusy(false);
    }
  }

  if (!canEdit) {
    return <span className="font-mono text-xs text-muted-foreground">{label}</span>;
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setDraft(min === undefined ? "" : String(min));
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-xs text-muted-foreground hover:bg-muted hover:text-foreground",
            min !== undefined && "text-foreground",
          )}
          aria-label={`Mínimo de ${productName}: ${label}`}
        >
          <BellRing className="size-3" aria-hidden />
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent className="flex w-64 flex-col gap-2" align="end">
        <Label htmlFor={`min-${productId}`}>Avisar cuando queden</Label>
        <Input
          id={`min-${productId}`}
          inputMode="numeric"
          className="font-mono"
          placeholder={String(DEFAULT_LOW_STOCK_MIN)}
          value={draft}
          onChange={(event) => setDraft(event.target.value.replace(/[^\d]/g, ""))}
          onKeyDown={(event) => {
            if (event.key === "Enter") void save();
          }}
          aria-invalid={invalid}
        />
        <p className="text-xs text-muted-foreground">
          Cuenta buen estado y con detalle. Vacío usa {DEFAULT_LOW_STOCK_MIN}; 0 no avisa.
        </p>
        <Button size="sm" onClick={() => void save()} disabled={busy || invalid || isOffline}>
          {busy && <Loader2 className="animate-spin" />}
          Guardar
        </Button>
      </PopoverContent>
    </Popover>
  );
}
