"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  CONDITION_LABELS,
  ConditionPicker,
  DEFAULT_REPAIR_DAYS,
  type ReceiveCondition,
} from "@/entities/inventory";
import type { Supplier } from "@/entities/supplier";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { reclassifyPieces, sendToRepair, writeOffPieces } from "../api/inventory";
import { parseQty, selectionCount, type PieceSelection } from "../model/target";

type DialogProps = {
  workspaceId: string;
  /** Con selección el diálogo está abierto; el padre lo monta con `key` para reiniciarlo. */
  selection: PieceSelection | null;
  onClose: () => void;
};

function showWarnings(warnings: string[]) {
  for (const warning of warnings) toast.warning(warning);
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function describe(selection: PieceSelection): string {
  if (selection.kind === "units") {
    const serials = selection.units.map((unit) => unit.serial);
    return `${selection.productName} · ${serials.length === 1 ? `serie ${serials[0]}` : `${serials.length} series`}`;
  }
  return `${selection.productName} · ${selection.available} en ${CONDITION_LABELS[
    selection.condition
  ].toLowerCase()}`;
}

/** Campo de cantidad sólo para piezas por cantidad; las series ya van elegidas. */
function QtyField({
  selection,
  value,
  onChange,
}: {
  selection: PieceSelection;
  value: string;
  onChange: (value: string) => void;
}) {
  if (selection.kind === "units") return null;
  const invalid = value !== "" && parseQty(value, selection.available) === null;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="piece-qty">Cantidad (hay {selection.available})</Label>
      <Input
        id="piece-qty"
        inputMode="numeric"
        className="font-mono"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid}
      />
      {invalid && (
        <p className="text-xs text-destructive">Entre 1 y {selection.available} piezas</p>
      )}
    </div>
  );
}

function ActionShell({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">{children}</div>
        <DialogFooter>{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function useQty(selection: PieceSelection | null) {
  const [raw, setRaw] = useState(() =>
    selection?.kind === "quantity" ? String(selection.available === 1 ? 1 : "") : "1",
  );
  const max = selection ? selectionCount(selection) : 0;
  const qty = selection?.kind === "units" ? selection.units.length : parseQty(raw, max);
  return { raw, setRaw, qty };
}

function currentCondition(selection: PieceSelection | null): string | null {
  if (!selection) return null;
  if (selection.kind === "quantity") return selection.condition;
  const conditions = new Set(selection.units.map((unit) => unit.condition));
  return conditions.size === 1 ? [...conditions][0] : null;
}

// ------------------------------------------------------------------------------ reclasificar

/** Reclasificar (D-5.2): "esta pieza en realidad tiene detalle". */
export function ReclassifyDialog({ workspaceId, selection, onClose }: DialogProps) {
  const { isOffline } = useNetworkStatus();
  const current = currentCondition(selection);
  const [toCondition, setToCondition] = useState<ReceiveCondition>(
    current === "detail" ? "good" : "detail",
  );
  const [reason, setReason] = useState("");
  const { raw, setRaw, qty } = useQty(selection);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!selection || qty === null) return;
    setBusy(true);
    try {
      const result = await reclassifyPieces({
        workspaceId,
        selection,
        qty,
        toCondition,
        reason: reason.trim() || null,
      });
      toast.success(`${result.moved} pieza(s) a “${CONDITION_LABELS[toCondition]}”`);
      showWarnings(result.warnings);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, "No se pudo reclasificar"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ActionShell
      open={selection !== null}
      onClose={onClose}
      title="Reclasificar"
      description={selection ? describe(selection) : ""}
      footer={
        <Button
          onClick={() => void submit()}
          disabled={busy || isOffline || qty === null || toCondition === current}
        >
          {busy && <Loader2 className="animate-spin" />}
          Reclasificar
        </Button>
      }
    >
      {selection && (
        <>
          <QtyField selection={selection} value={raw} onChange={setRaw} />
          <div className="flex flex-col gap-1.5">
            <Label>Nueva condición</Label>
            <ConditionPicker
              value={toCondition}
              onChange={setToCondition}
              disabled={current ? [current] : []}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reclassify-reason">Nota (opcional)</Label>
            <Input
              id="reclassify-reason"
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Rayón, empaque abierto, le falta una pieza…"
            />
          </div>
        </>
      )}
    </ActionShell>
  );
}

// ------------------------------------------------------------------------------ baja

/** Baja definitiva con motivo (D-5.4). Es destructiva: el botón lo dice y pide el motivo. */
export function WriteOffDialog({ workspaceId, selection, onClose }: DialogProps) {
  const { isOffline } = useNetworkStatus();
  const [reason, setReason] = useState("");
  const { raw, setRaw, qty } = useQty(selection);
  const [busy, setBusy] = useState(false);
  const validReason = reason.trim().length >= 3;

  async function submit() {
    if (!selection || qty === null || !validReason) return;
    setBusy(true);
    try {
      const result = await writeOffPieces({ workspaceId, selection, qty, reason: reason.trim() });
      toast.success(`${result.removed} pieza(s) dadas de baja`);
      showWarnings(result.warnings);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, "No se pudo dar de baja"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ActionShell
      open={selection !== null}
      onClose={onClose}
      title="Dar de baja"
      description={
        selection
          ? `${describe(selection)}. Sale del inventario para siempre; queda en el historial.`
          : ""
      }
      footer={
        <Button
          variant="destructive"
          onClick={() => void submit()}
          disabled={busy || isOffline || qty === null || !validReason}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Trash2 />}
          Dar de baja
        </Button>
      }
    >
      {selection && (
        <>
          <QtyField selection={selection} value={raw} onChange={setRaw} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="write-off-reason">Motivo</Label>
            <Textarea
              id="write-off-reason"
              value={reason}
              maxLength={300}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Se rompió sin arreglo, se perdió en el traslado…"
            />
          </div>
        </>
      )}
    </ActionShell>
  );
}

// ------------------------------------------------------------------------------ reparar

/** Manda piezas de la principal a un técnico (D-5.3). Técnicos primero; un proveedor también. */
export function SendToRepairDialog({
  workspaceId,
  selection,
  onClose,
  suppliers,
}: DialogProps & { suppliers: Supplier[] }) {
  const { isOffline } = useNetworkStatus();
  const active = suppliers.filter((supplier) => supplier.archivedAt === null);
  const technicians = active.filter((supplier) => supplier.type === "repair");
  const vendors = active.filter((supplier) => supplier.type !== "repair");
  const [supplierId, setSupplierId] = useState(technicians[0]?.id ?? "");
  const [days, setDays] = useState(String(DEFAULT_REPAIR_DAYS));
  const [notes, setNotes] = useState("");
  const { raw, setRaw, qty } = useQty(selection);
  const [busy, setBusy] = useState(false);
  const expectedDays = parseQty(days, 365);
  const single = selection?.kind === "units" && selection.units.length !== 1;

  async function submit() {
    if (!selection || qty === null || !supplierId || expectedDays === null || single) return;
    setBusy(true);
    try {
      const result = await sendToRepair({
        workspaceId,
        supplierId,
        target:
          selection.kind === "units"
            ? { kind: "unit", unitId: selection.units[0].id }
            : {
                kind: "quantity",
                productId: selection.productId,
                condition: selection.condition,
                qty,
              },
        expectedDays,
        notes: notes.trim() || null,
      });
      toast.success(`Enviada a reparación (${result.folio})`);
      showWarnings(result.warnings);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, "No se pudo mandar a reparar"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ActionShell
      open={selection !== null}
      onClose={onClose}
      title="Mandar a reparar"
      description={selection ? describe(selection) : ""}
      footer={
        <Button
          onClick={() => void submit()}
          disabled={
            busy || isOffline || qty === null || !supplierId || expectedDays === null || single
          }
        >
          {busy && <Loader2 className="animate-spin" />}
          Mandar a reparar
        </Button>
      }
    >
      {selection && (
        <>
          {single && (
            <p className="text-sm text-destructive">
              Las series se mandan a reparar de una en una.
            </p>
          )}
          <QtyField selection={selection} value={raw} onChange={setRaw} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="repair-supplier">Técnico</Label>
            {active.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Da de alta al técnico en Proveedores (tipo “reparación”).
              </p>
            ) : (
              <Select value={supplierId || undefined} onValueChange={setSupplierId}>
                <SelectTrigger id="repair-supplier" className="w-full">
                  <SelectValue placeholder="Elige al técnico" />
                </SelectTrigger>
                <SelectContent>
                  {technicians.length > 0 && (
                    <SelectGroup>
                      <SelectLabel>Técnicos</SelectLabel>
                      {technicians.map((supplier) => (
                        <SelectItem key={supplier.id} value={supplier.id}>
                          {supplier.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                  {vendors.length > 0 && (
                    <SelectGroup>
                      <SelectLabel>Proveedores</SelectLabel>
                      {vendors.map((supplier) => (
                        <SelectItem key={supplier.id} value={supplier.id}>
                          {supplier.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="repair-days">Días esperados</Label>
            <Input
              id="repair-days"
              inputMode="numeric"
              className="font-mono"
              value={days}
              onChange={(event) => setDays(event.target.value)}
              aria-invalid={expectedDays === null}
            />
            <p className="text-xs text-muted-foreground">Después de eso se avisa como vencida.</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="repair-notes">Qué tiene (opcional)</Label>
            <Textarea
              id="repair-notes"
              value={notes}
              maxLength={500}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Qué hay que arreglarle…"
            />
          </div>
        </>
      )}
    </ActionShell>
  );
}
