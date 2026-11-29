"use client";

import { Calculator, Loader2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS, type Condition } from "@/entities/inventory";
import { formatCents } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { closeBundle, type BundleSummary } from "../api/purchase-orders";

/**
 * Prorratea una caja surtida (D-4.2) y muestra el resumen: piezas, merma y costo asignado a cada
 * una. Si la caja ya estaba prorrateada, sólo se reparte lo no vendido (D-4.3).
 */
export function CloseBundleButton({
  workspaceId,
  orderId,
  lineId,
  label,
  reallocate,
}: {
  workspaceId: string;
  orderId: string;
  lineId: string;
  label: string;
  reallocate: boolean;
}) {
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState<BundleSummary | null>(null);

  async function run() {
    setRunning(true);
    try {
      setSummary(await closeBundle(workspaceId, orderId, lineId));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo prorratear");
    } finally {
      setRunning(false);
    }
  }

  const pieceCount = summary?.pieces.reduce((sum, piece) => sum + piece.qty, 0) ?? 0;

  return (
    <>
      <Button
        size="sm"
        variant={reallocate ? "outline" : "default"}
        onClick={() => void run()}
        disabled={running}
      >
        {running ? <Loader2 className="animate-spin" /> : <Calculator />}
        {reallocate ? "Volver a prorratear" : "Prorratear caja"}
      </Button>
      <Dialog open={summary !== null} onOpenChange={(open) => !open && setSummary(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{label}: costo repartido</DialogTitle>
            <DialogDescription>
              {pieceCount} piezas · {summary?.scrapPieces ?? 0} de merma a $0
              {summary?.reallocated ? " · se reabrió y repartió sólo lo no vendido" : ""}
            </DialogDescription>
          </DialogHeader>
          {summary && (
            <div className="flex flex-col gap-3">
              {summary.missingPriceProducts.length > 0 && (
                <p className="flex items-start gap-1.5 rounded-lg bg-muted p-2 text-xs text-foreground">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  Sin precio público: {summary.missingPriceProducts.join(", ")}. Se prorratearon con
                  el promedio de la caja; captúralo y vuelve a prorratear para afinarlo.
                </p>
              )}
              {summary.unallocatedCents > 0 && (
                <p className="flex items-start gap-1.5 rounded-lg bg-muted p-2 text-xs text-foreground">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  Toda la caja es merma:{" "}
                  <span className="font-mono">{formatCents(summary.unallocatedCents)}</span> quedan
                  como pérdida.
                </p>
              )}
              <ul className="divide-y divide-border rounded-lg border border-border">
                {summary.pieces.map((piece, index) => (
                  <li
                    key={`${piece.productId}-${piece.serial ?? piece.condition}-${index}`}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-foreground">
                        {piece.qty > 1 && <span className="font-mono">{piece.qty} × </span>}
                        {piece.productName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {CONDITION_LABELS[piece.condition as Condition] ?? piece.condition}
                        {piece.serial && <span className="font-mono"> · {piece.serial}</span>}
                      </span>
                    </span>
                    <span className="flex flex-col items-end font-mono">
                      <span className="text-foreground">{formatCents(piece.costCents)}</span>
                      {piece.qty > 1 && (
                        <span className="text-xs text-muted-foreground">
                          {formatCents(Math.round(piece.costCents / piece.qty))} c/u
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setSummary(null)}>Listo</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
