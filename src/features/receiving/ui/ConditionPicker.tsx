"use client";

import {
  CONDITION_HINTS,
  CONDITION_LABELS,
  RECEIVE_CONDITIONS,
  type ReceiveCondition,
} from "@/entities/inventory";
import { cn } from "@/shared/lib/utils";

/** Botones grandes de condición (uso con una mano en el teléfono). La elección se queda puesta
 * entre escaneos: en una caja casi todo es "bueno" y sólo se cambia para la excepción. */
export function ConditionPicker({
  value,
  onChange,
}: {
  value: ReceiveCondition;
  onChange: (condition: ReceiveCondition) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Condición" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {RECEIVE_CONDITIONS.map((condition) => (
        <button
          key={condition}
          type="button"
          role="radio"
          aria-checked={value === condition}
          onClick={() => onChange(condition)}
          className={cn(
            "flex min-h-14 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors",
            value === condition
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-foreground hover:bg-muted",
          )}
        >
          <span className="text-sm font-medium">{CONDITION_LABELS[condition]}</span>
          <span
            className={cn(
              "text-xs",
              value === condition ? "text-primary-foreground/80" : "text-muted-foreground",
            )}
          >
            {CONDITION_HINTS[condition]}
          </span>
        </button>
      ))}
    </div>
  );
}
