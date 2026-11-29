"use client";

import { cn } from "@/shared/lib/utils";
import { Combobox } from "@/shared/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

/** Valor de "todos" en los filtros de las tablas. */
export const FILTER_ALL = "__all__";

/** Más opciones que esto y el filtro se vuelve buscable (puntos, proveedores, categorías…). */
const SEARCHABLE_FROM = 8;

/**
 * Filtro de una tabla con "todos" al principio (Ajustes 3). Con pocas opciones es un `Select`;
 * cuando la lista crece (20 o 100 puntos) se vuelve un `Combobox` con búsqueda.
 */
export function FilterSelect({
  label,
  allLabel,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  /** "Punto: todos", "Todas las categorías"… */
  allLabel: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string; description?: string | null }>;
  className?: string;
}) {
  if (options.length >= SEARCHABLE_FROM) {
    return (
      <Combobox
        aria-label={label}
        className={cn("w-full sm:w-44", className)}
        value={value === FILTER_ALL ? null : value}
        onChange={(next) => onChange(next ?? FILTER_ALL)}
        noneLabel={allLabel}
        searchPlaceholder={`Buscar ${label.toLowerCase()}`}
        options={options}
      />
    );
  }
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={cn("w-full sm:w-44", className)} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={FILTER_ALL}>{allLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
