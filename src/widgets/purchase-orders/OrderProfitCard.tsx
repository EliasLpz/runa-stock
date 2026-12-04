"use client";

import { TrendingUp } from "lucide-react";
import { useProfitability } from "@/entities/profitability";
import { formatCents } from "@/shared/lib/format";
import { Skeleton } from "@/shared/ui/skeleton";

/** "¿Esta compra me dejó?" (Fase 10): el resumen de la orden; el detalle vive en Reportes. */
export function OrderProfitCard({
  workspaceId,
  orderId,
}: {
  workspaceId: string;
  orderId: string;
}) {
  const { data, isLoading } = useProfitability(workspaceId);
  if (isLoading) return <Skeleton className="h-24 w-full" />;
  const row = data?.orders.find((order) => order.orderId === orderId);
  if (!row || row.receivedQty === 0) return null;
  const tiles = [
    { label: "Recuperado", value: formatCents(row.recoveredCents) },
    { label: "Por recuperar", value: formatCents(row.toRecoverCents) },
    {
      label: row.open ? "Si vendes lo que queda" : "Resultado",
      value: formatCents(row.open ? row.projectedResultCents : row.resultCents),
      negative: (row.open ? row.projectedResultCents : row.resultCents) < 0,
    },
    { label: "Merma", value: `${Math.round(row.scrapRate * 100)}%` },
  ];
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
        <TrendingUp className="size-4 text-primary-text" aria-hidden />
        Rentabilidad
        <span className="text-xs font-normal text-muted-foreground">
          {row.open
            ? `abierta · quedan ${row.remainingQty} piezas${row.unpricedQty > 0 ? ` (${row.unpricedQty} sin precio preferente)` : ""}`
            : "cerrada · ya no queda stock"}
        </span>
      </h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="flex flex-col">
            <dt className="text-xs text-muted-foreground">{tile.label}</dt>
            <dd
              className={`font-mono text-lg ${tile.negative ? "text-destructive" : "text-foreground"}`}
            >
              {tile.value}
            </dd>
          </div>
        ))}
      </dl>
      {row.repairsCents > 0 && (
        <p className="text-xs text-muted-foreground">
          Incluye <span className="font-mono">{formatCents(row.repairsCents)}</span> de
          reparaciones.
        </p>
      )}
    </section>
  );
}
