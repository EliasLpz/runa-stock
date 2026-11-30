"use client";

import { History } from "lucide-react";
import { CONDITION_LABELS, MOVEMENT_TYPE_LABELS, type StockMovement } from "@/entities/inventory";
import { Skeleton } from "@/shared/ui/skeleton";

function formatDateTime(ms: number) {
  return new Date(ms).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
}

/** Historial del libro de movimientos (D-5.2): qué pasó, de dónde a dónde, quién y cuándo. */
export function MovementList({
  movements,
  isLoading,
  locationLabel,
  productName,
}: {
  movements: StockMovement[];
  isLoading: boolean;
  locationLabel: (locationId: string) => string;
  /** Si se da, cada movimiento dice de qué producto es (historial de una unidad no lo necesita). */
  productName?: (productId: string | null) => string;
}) {
  if (isLoading) return <Skeleton className="h-24 w-full" />;
  if (movements.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <History className="size-4" aria-hidden />
        Sin movimientos todavía.
      </p>
    );
  }
  return (
    <ol className="flex flex-col gap-2">
      {movements.map((movement) => {
        const place = (id: string | null) =>
          id?.startsWith("supplier:") || id === "purchase" ? "Compra" : id ? locationLabel(id) : "";
        const from = place(movement.from);
        const to = place(movement.to);
        const conditionChange =
          movement.fromCondition &&
          movement.condition &&
          movement.fromCondition !== movement.condition
            ? `${CONDITION_LABELS[movement.fromCondition]} → ${CONDITION_LABELS[movement.condition]}`
            : movement.condition
              ? CONDITION_LABELS[movement.condition]
              : null;
        return (
          <li key={movement.id} className="rounded-lg border border-border bg-card p-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-medium text-foreground">
                {MOVEMENT_TYPE_LABELS[movement.type]}
                {movement.type !== "cost_adjust" && (
                  <span className="font-mono text-muted-foreground"> × {movement.qty}</span>
                )}
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                {formatDateTime(movement.at)}
              </span>
            </div>
            {productName && movement.productId && (
              <p className="text-muted-foreground">{productName(movement.productId)}</p>
            )}
            <p className="text-muted-foreground">
              {[from && to && from !== to ? `${from} → ${to}` : from || to, conditionChange]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {movement.reason && <p className="text-foreground">“{movement.reason}”</p>}
            <p className="text-xs text-muted-foreground">
              {movement.actorName ?? "Alguien del equipo"}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
