"use client";

import { Loader2, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  PAYMENT_MODE_LABELS,
  PAYMENT_MODES,
  type Branch,
  type PaymentMode,
} from "@/entities/branch";
import { CONDITION_LABELS } from "@/entities/inventory";
import type { Product } from "@/entities/product";
import type { ProductPricing } from "@/entities/product-pricing";
import { suggestBranchPrice, useBranchPrices } from "@/entities/transfer";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { formatCents } from "@/shared/lib/format";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { saveTransfer } from "../api/transfers";
import {
  draftPrice,
  draftQty,
  draftToLines,
  draftTotalCents,
  type DraftLine,
} from "../model/draft";

export type TransferDialogProps = {
  workspaceId: string;
  open: boolean;
  onClose: () => void;
  branches: Branch[];
  /** Filas iniciales (de la selección del inventario o de un borrador). */
  seeds: DraftLine[];
  productsById: Record<string, Product | undefined>;
  directPrices: Record<string, ProductPricing>;
  transferId?: string | null;
  initialBranchId?: string | null;
  initialPaymentMode?: PaymentMode | null;
  initialNotes?: string | null;
  /** Solicitud del punto que atiende (Fase 11): al enviarla queda surtida. */
  requestId?: string | null;
  onSaved?: (transferId: string) => void;
};

/**
 * Asignar a un punto (D-6.1 a D-6.5): tabla editable con precio sugerido por punto, "aplicar a
 * todos", series a elegir, forma de pago y total. Una sola pieza usa el mismo diálogo.
 */
export function TransferDialog({
  workspaceId,
  open,
  onClose,
  branches,
  seeds,
  productsById,
  directPrices,
  transferId = null,
  initialBranchId = null,
  initialPaymentMode = null,
  initialNotes = null,
  requestId = null,
  onSaved,
}: TransferDialogProps) {
  const { isOffline } = useNetworkStatus();
  const active = branches.filter((branch) => branch.status === "active");
  const [branchId, setBranchId] = useState<string>(initialBranchId ?? active[0]?.id ?? "");
  const branch = active.find((candidate) => candidate.id === branchId) ?? null;
  const [paymentMode, setPaymentMode] = useState<PaymentMode | null>(initialPaymentMode);
  const [lines, setLines] = useState<DraftLine[]>(seeds);
  const [bulkPrice, setBulkPrice] = useState("");
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [busy, setBusy] = useState<"draft" | "send" | null>(null);
  const lastPrices = useBranchPrices(workspaceId, branchId || null);
  const mode: PaymentMode = paymentMode ?? branch?.defaultPaymentMode ?? "consignment";

  /** Lo que se ve y se manda: el precio tecleado o el sugerido para ese punto. */
  const effective = lines.map((line) => {
    if (line.priceTouched) return line;
    const suggestion = suggestBranchPrice({
      lastPriceCents: lastPrices[line.productId] ?? null,
      directPriceCents: directPrices[line.productId]?.directPriceCents ?? null,
      markupPct: branch?.defaultMarkupPct ?? null,
      publicPriceCents: productsById[line.productId]?.publicPriceCents ?? null,
    });
    return { ...line, price: centsToInput(suggestion) };
  });
  const payload = draftToLines(effective);
  const total = draftTotalCents(effective);

  function patch(key: string, fields: Partial<DraftLine>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...fields } : line)),
    );
  }

  function applyToAll() {
    const cents = parsePesosInput(bulkPrice);
    if (cents === null || Number.isNaN(cents)) return;
    setLines((current) =>
      current.map((line) => ({ ...line, price: centsToInput(cents), priceTouched: true })),
    );
  }

  async function submit(send: boolean) {
    if (!payload || !branchId) return;
    setBusy(send ? "send" : "draft");
    try {
      const result = await saveTransfer({
        workspaceId,
        transferId,
        send,
        transfer: {
          toLocationId: branchId,
          paymentMode: mode,
          notes: notes.trim() || null,
          lines: payload,
          requestId,
        },
      });
      toast.success(
        send
          ? `${result.folio} enviada a ${branch?.name ?? "el punto"}`
          : `${result.folio} guardada como borrador`,
      );
      for (const warning of result.warnings) toast.warning(warning);
      onSaved?.(result.transferId);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la asignación");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{transferId ? "Editar asignación" : "Asignar a punto"}</DialogTitle>
          <DialogDescription>
            El precio a punto queda congelado al enviar. Las piezas salen de la bodega principal.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="transfer-branch">Punto</Label>
            {active.length === 0 ? (
              <p className="text-sm text-muted-foreground">Da de alta un punto primero.</p>
            ) : (
              <Select
                value={branchId || undefined}
                onValueChange={(next) => {
                  setBranchId(next);
                  setPaymentMode(null);
                }}
              >
                <SelectTrigger id="transfer-branch" className="w-full">
                  <SelectValue placeholder="Elige el punto" />
                </SelectTrigger>
                <SelectContent>
                  {active.map((candidate) => (
                    <SelectItem key={candidate.id} value={candidate.id}>
                      {candidate.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="transfer-mode">Forma de pago</Label>
            <Select value={mode} onValueChange={(next) => setPaymentMode(next as PaymentMode)}>
              <SelectTrigger id="transfer-mode" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_MODES.map((candidate) => (
                  <SelectItem key={candidate} value={candidate}>
                    {PAYMENT_MODE_LABELS[candidate]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-end gap-2">
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor="transfer-bulk">Aplicar precio a todos</Label>
            <Input
              id="transfer-bulk"
              inputMode="decimal"
              className="font-mono"
              placeholder="0.00"
              value={bulkPrice}
              onChange={(event) => setBulkPrice(event.target.value)}
            />
          </div>
          <Button type="button" variant="outline" onClick={applyToAll}>
            Aplicar
          </Button>
        </div>

        <ul className="flex flex-col gap-3">
          {effective.map((line) => {
            const qty = draftQty(line);
            const price = draftPrice(line);
            return (
              <li
                key={line.key}
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-medium text-foreground">{line.productName}</span>
                    <span className="text-xs text-muted-foreground">
                      {CONDITION_LABELS[line.condition]} · hay{" "}
                      <span className="font-mono">{line.available}</span> en la principal
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Quitar línea"
                    onClick={() => setLines((current) => current.filter((c) => c.key !== line.key))}
                  >
                    <Trash2 />
                  </Button>
                </div>
                {line.serialized ? (
                  <div className="flex flex-wrap gap-2">
                    {line.unitOptions.map((unit) => (
                      <label
                        key={unit.id}
                        className="flex items-center gap-2 rounded-lg border border-border px-2 py-1 text-sm"
                      >
                        <Checkbox
                          checked={line.unitIds.includes(unit.id)}
                          onCheckedChange={(checked) =>
                            patch(line.key, {
                              unitIds:
                                checked === true
                                  ? [...line.unitIds, unit.id]
                                  : line.unitIds.filter((id) => id !== unit.id),
                            })
                          }
                        />
                        <span className="font-mono">{unit.serial}</span>
                      </label>
                    ))}
                    {line.unitOptions.length === 0 && (
                      <p className="text-sm text-destructive">No hay series disponibles.</p>
                    )}
                  </div>
                ) : null}
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">Piezas</Label>
                    <Input
                      inputMode="numeric"
                      className="font-mono"
                      value={line.serialized ? String(line.unitIds.length) : line.qty}
                      disabled={line.serialized}
                      aria-invalid={qty === null}
                      onChange={(event) => patch(line.key, { qty: event.target.value })}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-xs">Precio a punto</Label>
                    <Input
                      inputMode="decimal"
                      className="font-mono"
                      value={line.price}
                      aria-invalid={price === null}
                      placeholder="0.00"
                      onChange={(event) =>
                        patch(line.key, { price: event.target.value, priceTouched: true })
                      }
                    />
                  </div>
                  <div className="flex flex-col items-end justify-end gap-1">
                    <span className="text-xs text-muted-foreground">Subtotal</span>
                    <span className="font-mono text-foreground">
                      {formatCents((qty ?? 0) * (price ?? 0))}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {lines.length === 0 && (
          <p className="text-sm text-muted-foreground">No quedan líneas en la asignación.</p>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="transfer-notes">Nota (opcional)</Label>
          <Textarea
            id="transfer-notes"
            value={notes}
            maxLength={500}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>

        <DialogFooter className="items-center gap-3 sm:justify-between">
          <span className="text-sm text-muted-foreground">
            Total <span className="font-mono text-lg text-foreground">{formatCents(total)}</span>
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => void submit(false)}
              disabled={busy !== null || isOffline || !payload || !branchId}
            >
              {busy === "draft" && <Loader2 className="animate-spin" />}
              Guardar borrador
            </Button>
            <Button
              onClick={() => void submit(true)}
              disabled={busy !== null || isOffline || !payload || !branchId}
            >
              {busy === "send" ? <Loader2 className="animate-spin" /> : <Send />}
              Enviar
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
