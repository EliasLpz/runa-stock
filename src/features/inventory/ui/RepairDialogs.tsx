"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ConditionPicker, type ReceiveCondition, type Repair } from "@/entities/inventory";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { returnFromRepair, setRepairCost } from "../api/inventory";

function repairLabel(repair: Repair): string {
  return `${repair.folio} · ${repair.productName}${repair.serial ? ` · ${repair.serial}` : ` · ${repair.qty} pieza(s)`}`;
}

function CostField({
  value,
  onChange,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  id: string;
}) {
  const invalid = Number.isNaN(parsePesosInput(value));
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Lo que cobró el técnico</Label>
      <Input
        id={id}
        inputMode="decimal"
        className="font-mono"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid}
        placeholder="0.00"
      />
      {invalid ? (
        <p className="text-xs text-destructive">Monto inválido (ej. 850.00)</p>
      ) : (
        <p className="text-xs text-muted-foreground">Se suma al costo de la pieza.</p>
      )}
    </div>
  );
}

/**
 * Cierra una reparación: regresó (con su condición) o se perdió. El costo sólo lo captura el
 * admin; operaciones la regresa sin costo y el admin lo pone después.
 */
export function ReturnRepairDialog({
  workspaceId,
  repair,
  canSetCost,
  onClose,
}: {
  workspaceId: string;
  repair: Repair | null;
  canSetCost: boolean;
  onClose: () => void;
}) {
  const { isOffline } = useNetworkStatus();
  const [outcome, setOutcome] = useState<"back" | "lost">("back");
  const [condition, setCondition] = useState<ReceiveCondition>("good");
  const [cost, setCost] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const costCents = canSetCost ? parsePesosInput(cost) : null;
  const invalid = Number.isNaN(costCents);

  async function submit() {
    if (!repair || invalid) return;
    setBusy(true);
    try {
      const result = await returnFromRepair({
        workspaceId,
        repairId: repair.id,
        outcome,
        resultCondition: outcome === "back" ? condition : null,
        costCents,
        notes: notes.trim() || null,
      });
      toast.success(outcome === "back" ? "Regresó a la bodega" : "Quedó como perdida");
      for (const warning of result.warnings) toast.warning(warning);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cerrar la reparación");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={repair !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Cerrar reparación</DialogTitle>
          <DialogDescription>{repair ? repairLabel(repair) : ""}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div role="radiogroup" aria-label="Resultado" className="grid grid-cols-2 gap-2">
            {(
              [
                ["back", "Regresó"],
                ["lost", "Se perdió"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={outcome === value}
                onClick={() => setOutcome(value)}
                className={cn(
                  "min-h-12 rounded-xl border px-3 text-sm font-medium transition-colors",
                  outcome === value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-muted",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {outcome === "back" ? (
            <div className="flex flex-col gap-1.5">
              <Label>¿Cómo regresó?</Label>
              <ConditionPicker
                value={condition}
                onChange={setCondition}
                // Lo que vuelve de reparación ya no es nuevo (D-26.5).
                disabled={["new"]}
              />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              La pieza se da de baja como “Perdida en reparación”; su costo cuenta como merma.
            </p>
          )}
          {canSetCost && <CostField id="return-cost" value={cost} onChange={setCost} />}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="return-notes">Nota (opcional)</Label>
            <Textarea
              id="return-notes"
              value={notes}
              maxLength={500}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant={outcome === "lost" ? "destructive" : "default"}
            onClick={() => void submit()}
            disabled={busy || isOffline || invalid}
          >
            {busy && <Loader2 className="animate-spin" />}
            {outcome === "back" ? "Recibir de vuelta" : "Marcar como perdida"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Captura o corrige lo que cobró el técnico en una reparación ya cerrada (sólo admin). */
export function RepairCostDialog({
  workspaceId,
  repair,
  onClose,
}: {
  workspaceId: string;
  repair: Repair | null;
  onClose: () => void;
}) {
  const { isOffline } = useNetworkStatus();
  const [cost, setCost] = useState(() => centsToInput(repair?.costCents ?? null));
  const [busy, setBusy] = useState(false);
  const costCents = parsePesosInput(cost);
  const invalid = Number.isNaN(costCents) || costCents === null;

  async function submit() {
    if (!repair || invalid || costCents === null) return;
    setBusy(true);
    try {
      const result = await setRepairCost({ workspaceId, repairId: repair.id, costCents });
      toast.success("Costo guardado");
      for (const warning of result.warnings) toast.warning(warning);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el costo");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={repair !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Costo de la reparación</DialogTitle>
          <DialogDescription>{repair ? repairLabel(repair) : ""}</DialogDescription>
        </DialogHeader>
        <CostField id="repair-cost" value={cost} onChange={setCost} />
        <DialogFooter>
          <Button onClick={() => void submit()} disabled={busy || isOffline || invalid}>
            {busy && <Loader2 className="animate-spin" />}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
