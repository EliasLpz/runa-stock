"use client";

import { CheckCircle2, Circle, Loader2, PackageCheck, Undo2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS } from "@/entities/inventory";
import type { Product } from "@/entities/product";
import { lineOpenUnitIds, lineOutstanding, type Transfer } from "@/entities/transfer";
import { ScannerInput } from "@/features/scanner";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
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
import { receiveTransfer, returnTransfer } from "../api/transfers";

/** Piezas por recibir de cada línea (lo enviado menos lo rechazado en el camino). */
function pendingOf(line: Transfer["lines"][number]) {
  const unitIds = line.unitIds.filter((id) => !line.returnedUnitIds.includes(id));
  return {
    qty: line.unitIds.length > 0 ? unitIds.length : lineOutstanding(line),
    serials: line.serials.filter((_, index) => unitIds.includes(line.unitIds[index])),
  };
}

/**
 * El punto recibe la asignación. Escanear es opcional: sirve para palomear lo que llegó antes de
 * confirmar; si falta algo se recibe lo que sí llegó y lo demás se devuelve.
 */
export function ReceiveTransferDialog({
  workspaceId,
  transfer,
  productsById,
  open,
  onClose,
}: {
  workspaceId: string;
  transfer: Transfer;
  productsById: Record<string, Product | undefined>;
  open: boolean;
  onClose: () => void;
}) {
  const { isOffline } = useNetworkStatus();
  const [scanned, setScanned] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const lines = transfer.lines
    .map((line) => ({ line, ...pendingOf(line) }))
    .filter((entry) => entry.qty > 0);

  function handleScan(code: string) {
    const match = lines.find(
      ({ line, serials }) =>
        serials.includes(code) || productsById[line.productId]?.barcodes.includes(code),
    );
    if (!match) {
      toast.error(`“${code}” no viene en esta asignación`);
      return;
    }
    setScanned((current) => ({
      ...current,
      [match.line.lineId]: Math.min(match.qty, (current[match.line.lineId] ?? 0) + 1),
    }));
  }

  async function submit() {
    setBusy(true);
    try {
      const result = await receiveTransfer(workspaceId, transfer.id);
      toast.success(`${transfer.folio} recibida`);
      for (const warning of result.warnings) toast.warning(warning);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo recibir");
    } finally {
      setBusy(false);
    }
  }

  const complete = lines.every(({ line, qty }) => (scanned[line.lineId] ?? 0) >= qty);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Recibir {transfer.folio}</DialogTitle>
          <DialogDescription>
            Escanea para palomear lo que llegó (opcional). Si falta algo, recíbela y devuelve lo que
            no venía.
          </DialogDescription>
        </DialogHeader>
        <ScannerInput camera onScan={handleScan} placeholder="Escanea código o serie" />
        <ul className="flex flex-col gap-2">
          {lines.map(({ line, qty, serials }) => {
            const count = scanned[line.lineId] ?? 0;
            const done = count >= qty;
            return (
              <li
                key={line.lineId}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {done ? (
                    <CheckCircle2 className="size-4 shrink-0 text-primary-text" aria-hidden />
                  ) : (
                    <Circle className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm text-foreground">{line.productName}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {CONDITION_LABELS[line.condition]}
                      {serials.length > 0 && ` · ${serials.join(", ")}`}
                    </span>
                  </div>
                </div>
                <span className="font-mono text-sm text-foreground">
                  {count}/{qty}
                </span>
              </li>
            );
          })}
        </ul>
        <DialogFooter>
          <Button onClick={() => void submit()} disabled={busy || isOffline || lines.length === 0}>
            {busy ? <Loader2 className="animate-spin" /> : <PackageCheck />}
            {complete ? "Recibir todo" : "Recibir"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Devolución punto → bodega (total o parcial) o rechazo de lo que viene en camino. */
export function ReturnTransferDialog({
  workspaceId,
  transfer,
  open,
  onClose,
}: {
  workspaceId: string;
  transfer: Transfer;
  open: boolean;
  onClose: () => void;
}) {
  const { isOffline } = useNetworkStatus();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, string[]>>({});
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const lines = transfer.lines.filter((line) => lineOutstanding(line) > 0);

  const requests = lines
    .map((line) => {
      if (line.unitIds.length > 0) {
        const unitIds = units[line.lineId] ?? [];
        return { lineId: line.lineId, qty: unitIds.length, unitIds, price: line.branchPriceCents };
      }
      const raw = (quantities[line.lineId] ?? "").trim();
      const qty = /^\d+$/.test(raw) ? Number(raw) : 0;
      return { lineId: line.lineId, qty, unitIds: [], price: line.branchPriceCents };
    })
    .filter((request) => request.qty > 0);
  const invalid = lines.some((line) => {
    if (line.unitIds.length > 0) return false;
    const raw = (quantities[line.lineId] ?? "").trim();
    return raw !== "" && (!/^\d+$/.test(raw) || Number(raw) > lineOutstanding(line));
  });
  const amount = requests.reduce((sum, request) => sum + request.qty * request.price, 0);

  async function submit() {
    if (requests.length === 0 || invalid) return;
    setBusy(true);
    try {
      await returnTransfer({
        workspaceId,
        transferId: transfer.id,
        lines: requests.map(({ lineId, qty, unitIds }) => ({ lineId, qty, unitIds })),
        reason: reason.trim() || null,
      });
      toast.success("Devolución registrada");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo devolver");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {transfer.status === "sent" ? "Rechazar piezas" : "Devolver a la bodega"}
          </DialogTitle>
          <DialogDescription>
            {transfer.folio} · las piezas vuelven a la bodega principal
            {transfer.paymentMode !== "consignment" && " y se descuentan de la cuenta del punto"}.
          </DialogDescription>
        </DialogHeader>
        <ul className="flex flex-col gap-3">
          {lines.map((line) => {
            const pendingUnits = line.unitIds
              .map((id, index) => ({ id, serial: line.serials[index] }))
              .filter((unit) => lineOpenUnitIds(line).includes(unit.id));
            return (
              <li
                key={line.lineId}
                className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{line.productName}</span>
                  <span className="text-xs text-muted-foreground">
                    {CONDITION_LABELS[line.condition]} · quedan{" "}
                    <span className="font-mono">{lineOutstanding(line)}</span>
                  </span>
                </div>
                {line.unitIds.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {pendingUnits.map((unit) => (
                      <label
                        key={unit.id}
                        className="flex items-center gap-2 rounded-lg border border-border px-2 py-1 text-sm"
                      >
                        <Checkbox
                          checked={(units[line.lineId] ?? []).includes(unit.id)}
                          onCheckedChange={(checked) =>
                            setUnits((current) => {
                              const list = current[line.lineId] ?? [];
                              return {
                                ...current,
                                [line.lineId]:
                                  checked === true
                                    ? [...list, unit.id]
                                    : list.filter((id) => id !== unit.id),
                              };
                            })
                          }
                        />
                        <span className="font-mono">{unit.serial}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <Input
                    inputMode="numeric"
                    className="font-mono"
                    placeholder="0"
                    aria-label={`Piezas de ${line.productName}`}
                    value={quantities[line.lineId] ?? ""}
                    onChange={(event) =>
                      setQuantities((current) => ({
                        ...current,
                        [line.lineId]: event.target.value,
                      }))
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="return-reason">Motivo (opcional)</Label>
          <Textarea
            id="return-reason"
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
            placeholder="No se vendió, llegó dañado…"
          />
        </div>
        <DialogFooter className="items-center gap-3 sm:justify-between">
          <span className="text-sm text-muted-foreground">
            Al precio a punto:{" "}
            <span className="font-mono text-foreground">{formatCents(amount)}</span>
          </span>
          <Button
            onClick={() => void submit()}
            disabled={busy || isOffline || requests.length === 0 || invalid}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Undo2 />}
            Devolver
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
