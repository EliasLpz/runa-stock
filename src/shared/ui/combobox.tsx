"use client";

import { CheckIcon, ChevronDownIcon, Plus, Search } from "lucide-react";
import * as React from "react";
import { matchesSearch } from "@/shared/lib/text";
import { cn } from "@/shared/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";

export type ComboboxOption = {
  value: string;
  label: string;
  /** Segunda línea, en gris (teléfono, tipo, ubicación…). También se busca. */
  description?: string | null;
  /** Encabezado de grupo; las opciones de un grupo deben ir juntas. */
  group?: string;
  /** Más texto donde buscar (códigos, alias). */
  keywords?: Array<string | null | undefined>;
};

/** Cuántas opciones se pintan a la vez: con cientos, buscar es más rápido que hacer scroll. */
const MAX_VISIBLE = 80;

type ComboboxProps = {
  id?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  options: ComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  /** Opción "ninguno" al principio (p. ej. "Mostrador (sin cliente)"); elegirla da `null`. */
  noneLabel?: string;
  /**
   * Alta en el momento (Ajustes 3): un renglón al final que cierra la lista y llama con lo que se
   * había escrito, para abrir el formulario ya con ese nombre.
   */
  create?: { label: string; onCreate: (query: string) => void };
  disabled?: boolean;
  size?: "sm" | "default";
  className?: string;
  /** Icono a la izquierda del valor (p. ej. el de ubicación). */
  icon?: React.ReactNode;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
};

/**
 * Selector con búsqueda (Ajustes 3): reemplaza a `Select` donde la lista sale de un catálogo y
 * puede crecer (clientes, proveedores, productos, puntos, encargados). Teclado: flechas, Enter y
 * Escape. Los catálogos cortos y fijos (estado, método de pago) siguen con `Select`.
 */
export function Combobox({
  id,
  value,
  onChange,
  options,
  placeholder = "Elige una opción",
  searchPlaceholder = "Buscar…",
  emptyText = "Sin resultados",
  noneLabel,
  create,
  disabled,
  size = "default",
  className,
  icon,
  ...aria
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [active, setActive] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement>(null);
  const listId = React.useId();

  const selected = options.find((option) => option.value === value) ?? null;
  const filtered = React.useMemo(
    () =>
      options.filter((option) =>
        matchesSearch(query, [
          option.label,
          option.description,
          option.group,
          ...(option.keywords ?? []),
        ]),
      ),
    [options, query],
  );
  const visible = filtered.slice(0, MAX_VISIBLE);
  const showNone = Boolean(noneLabel) && query.trim() === "";
  // Renglones navegables: [ninguno] + opciones + [crear].
  const rows: Array<
    { kind: "none" } | { kind: "option"; option: ComboboxOption } | { kind: "create" }
  > = [
    ...(showNone ? [{ kind: "none" as const }] : []),
    ...visible.map((option) => ({ kind: "option" as const, option })),
    ...(create ? [{ kind: "create" as const }] : []),
  ];

  function openChange(next: boolean) {
    setOpen(next);
    if (next) {
      setQuery("");
      const index = visible.findIndex((option) => option.value === value);
      setActive(Math.max(0, index + (noneLabel ? 1 : 0)));
    }
  }

  function choose(row: (typeof rows)[number]) {
    setOpen(false);
    if (row.kind === "none") onChange(null);
    else if (row.kind === "option") onChange(row.option.value);
    else create?.onCreate(query.trim());
  }

  React.useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => Math.min(rows.length - 1, current + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => Math.max(0, current - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const row = rows[active];
      if (row) choose(row);
    }
  }

  const label = selected?.label ?? (value === null && noneLabel ? noneLabel : null);
  let lastGroup: string | undefined;

  return (
    <Popover open={open} onOpenChange={openChange} modal>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={aria["aria-label"]}
          aria-invalid={aria["aria-invalid"]}
          data-size={size}
          className={cn(
            "flex w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent py-2 pr-2 pl-2.5 text-left text-sm whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[size=default]:h-8 data-[size=sm]:h-7 data-[size=sm]:rounded-[min(var(--radius-md),10px)] dark:bg-input/30 dark:hover:bg-input/50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
            className,
          )}
        >
          {icon}
          <span className={cn("min-w-0 flex-1 truncate", !label && "text-muted-foreground")}>
            {label ?? placeholder}
          </span>
          <ChevronDownIcon className="size-4 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="flex w-(--radix-popover-trigger-width) max-w-[calc(100vw-2rem)] min-w-60 flex-col p-0"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).querySelector("input")?.focus();
        }}
      >
        <div className="flex items-center gap-2 border-b border-border px-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            aria-controls={listId}
            aria-activedescendant={rows[active] ? `${listId}-${active}` : undefined}
            className="h-9 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          className="max-h-[min(18rem,var(--radix-popover-content-available-height))] overflow-y-auto overscroll-contain p-1"
        >
          {rows.map((row, index) => {
            if (row.kind === "create") {
              return (
                <React.Fragment key="__create__">
                  {visible.length === 0 && !showNone && (
                    <p className="px-2 py-3 text-center text-sm text-muted-foreground">
                      {emptyText}
                    </p>
                  )}
                  <button
                    type="button"
                    id={`${listId}-${index}`}
                    data-index={index}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => choose(row)}
                    className={cn(
                      "mt-1 flex w-full items-center gap-1.5 rounded-md border-t border-border px-1.5 py-1.5 text-left text-sm font-medium text-primary-text",
                      active === index && "bg-accent",
                    )}
                  >
                    <Plus className="size-4" />
                    {query.trim() ? `${create?.label}: “${query.trim()}”` : create?.label}
                  </button>
                </React.Fragment>
              );
            }
            const isNone = row.kind === "none";
            const option = row.kind === "option" ? row.option : null;
            const header = option?.group && option.group !== lastGroup ? option.group : undefined;
            if (option) lastGroup = option.group;
            const isSelected = isNone ? value === null : option?.value === value;
            return (
              <React.Fragment key={isNone ? "__none__" : option?.value}>
                {header && (
                  <div className="px-1.5 pt-2 pb-1 text-xs text-muted-foreground">{header}</div>
                )}
                <div
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  data-index={index}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(row)}
                  className={cn(
                    "relative flex cursor-default flex-col rounded-md py-1 pr-8 pl-1.5 text-sm select-none",
                    active === index && "bg-accent text-accent-foreground",
                  )}
                >
                  <span className="truncate">{isNone ? noneLabel : option?.label}</span>
                  {option?.description && (
                    <span className="truncate text-xs text-muted-foreground">
                      {option.description}
                    </span>
                  )}
                  {isSelected && (
                    <CheckIcon className="absolute top-1/2 right-2 size-4 -translate-y-1/2" />
                  )}
                </div>
              </React.Fragment>
            );
          })}
          {visible.length === 0 && !showNone && !create && (
            <p className="px-2 py-4 text-center text-sm text-muted-foreground">{emptyText}</p>
          )}
          {filtered.length > MAX_VISIBLE && (
            <p className="px-2 py-2 text-center text-xs text-muted-foreground">
              Hay {filtered.length - MAX_VISIBLE} más: escribe para encontrarlos.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
