"use client";

import { Check, Loader2, Pencil, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { PurchaseOrder } from "@/entities/purchase-order";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { setLineUnitCost } from "../api/purchase-orders";

type Line = PurchaseOrder["lines"][number];

/**
 * Costo por pieza de la línea en «Contar y revisar»: el admin lo ve y lo confirma o corrige ahí
 * mismo, sin abrir la orden. Lo ya clasificado conserva su costo.
 */
export function LineCostEditor({
  workspaceId,
  orderId,
  line,
  disabled,
}: {
  workspaceId: string;
  orderId: string;
  line: Line;
  disabled?: boolean;
}) {
  const cost = line.unitCostCents ?? null;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  if (line.kind !== "item") return null;

  function start() {
    setValue(centsToInput(cost));
    setEditing(true);
  }

  async function save() {
    const cents = parsePesosInput(value);
    if (cents === null || Number.isNaN(cents)) {
      toast.error("Escribe el costo en pesos, p. ej. 1500 o 1500.50");
      return;
    }
    setSaving(true);
    try {
      const result = await setLineUnitCost({
        workspaceId,
        orderId,
        lineId: line.lineId,
        unitCostCents: cents,
      });
      toast.success(
        result.classified > 0
          ? `Costo guardado. Las ${result.classified} ya clasificadas conservan el anterior.`
          : "Costo guardado",
      );
      setEditing(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el costo");
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`line-cost-${line.lineId}`} className="text-xs text-muted-foreground">
          ¿Cuánto te costó cada una?
        </label>
        <Input
          id={`line-cost-${line.lineId}`}
          autoFocus
          inputMode="decimal"
          placeholder="0.00"
          className="h-8 w-32 font-mono"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void save();
            if (event.key === "Escape") setEditing(false);
          }}
        />
        <Button
          size="icon-sm"
          aria-label="Guardar costo"
          disabled={saving}
          onClick={() => void save()}
        >
          {saving ? <Loader2 className="animate-spin" /> : <Check />}
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Cancelar"
          disabled={saving}
          onClick={() => setEditing(false)}
        >
          <X />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span>
        Costo c/u:{" "}
        {cost !== null ? (
          <span className="font-mono text-foreground">{formatCents(cost)}</span>
        ) : (
          <span className="text-foreground">sin costo</span>
        )}
      </span>
      <Button size="sm" variant="outline" className="h-7" disabled={disabled} onClick={start}>
        <Pencil />
        {cost !== null ? "Cambiar" : "Poner costo"}
      </Button>
    </div>
  );
}
