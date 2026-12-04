import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import { CONDITION_LABELS, type Condition } from "../model/schema";

/**
 * Color de cada condición (sexta tanda de ajustes): se reconoce de un vistazo en cualquier tabla.
 * Son colores de **estado**, no de marca: no cambian con los colores de la bodega y cada uno se
 * lee en claro y en oscuro (texto oscuro sobre tinte en claro, claro sobre tinte en oscuro).
 */
export const CONDITION_TONES: Record<Condition, string> = {
  new: "border-blue-500/35 bg-blue-500/10 text-blue-800 dark:text-blue-300",
  good: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  detail: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  repairable: "border-orange-500/35 bg-orange-500/10 text-orange-800 dark:text-orange-300",
  in_repair: "border-sky-500/35 bg-sky-500/10 text-sky-800 dark:text-sky-300",
  scrap: "border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-300",
  parts: "border-violet-500/35 bg-violet-500/10 text-violet-800 dark:text-violet-300",
};

/** Etiqueta de condición con su color. `qty` antepone la cantidad en Geist Mono. */
export function ConditionBadge({
  condition,
  qty,
  className,
  children,
}: {
  condition: Condition;
  qty?: number;
  className?: string;
  /** Texto extra después de la condición (p. ej. "· hay 3"). */
  children?: ReactNode;
}) {
  return (
    <span
      data-condition={condition}
      className={cn(
        "inline-flex h-5 w-fit shrink-0 items-center gap-1 rounded-4xl border px-2 text-xs font-medium whitespace-nowrap",
        CONDITION_TONES[condition],
        className,
      )}
    >
      {qty !== undefined && <span className="font-mono">{qty}</span>}
      {CONDITION_LABELS[condition] ?? condition}
      {children}
    </span>
  );
}
