"use client";

import { AlertTriangle, Camera, Minus, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS, ConditionBadge, type Condition } from "@/entities/inventory";
import { normalizeBarcode } from "@/entities/product";
import {
  CameraScanner,
  readScannerMode,
  ScannerInput,
  writeScannerMode,
  type ScannerMode,
} from "@/features/scanner";
import { formatCents } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Combobox } from "@/shared/ui/combobox";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import {
  addProduct,
  addScanned,
  availableQty,
  availableUnits,
  belowReference,
  cartLineProfit,
  cartProfit,
  cartLinePrice,
  cartLineQty,
  changeLineCondition,
  choosePrice,
  lineAvailable,
  lineChoice,
  sellableConditions,
  repriceLines,
  wholesaleShort,
  type AddResult,
  type CartLine,
  type PriceChoice,
  type SellContext,
} from "../model/cart";

/**
 * Carrito con escáner (pistola por omisión, botón de cámara, D-3) y búsqueda por nombre. Avisa,
 * sin bloquear, cuando un precio queda bajo su referencia.
 */
export function CartEditor({
  context,
  lines,
  onChange: setLines,
  atMain,
  preferred = false,
}: {
  context: SellContext;
  lines: CartLine[];
  onChange: (lines: CartLine[]) => void;
  atMain: boolean;
  /** El cliente elegido es preferente (Fase 27): se sugiere su precio en la principal. */
  preferred?: boolean;
}) {
  const scannerRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<ScannerMode>(() =>
    typeof window === "undefined" ? "gun" : readScannerMode(),
  );
  const refLabel = atMain ? "precio más bajo que pusiste (preferente o mayoreo)" : "precio a punto";
  // Cada cambio vuelve a sugerir el precio de lo que nadie tocó (mayoreo por piezas, Fase 27).
  const onChange = (next: CartLine[]) => setLines(repriceLines(next, context, preferred));
  const totalProfit = cartProfit(lines, context);

  function apply(result: AddResult) {
    if (result.error) toast.error(result.error);
    else onChange(result.lines);
  }

  function handleScan(raw: string) {
    apply(addScanned(lines, context, normalizeBarcode(raw) ?? raw.trim()));
    // Con la cámara no se enfoca: en el teléfono abriría el teclado encima de la vista.
    if (mode === "gun") scannerRef.current?.focus();
  }

  function changeMode(next: ScannerMode) {
    setMode(next);
    writeScannerMode(next);
  }

  function patch(key: string, fields: Partial<CartLine>) {
    onChange(lines.map((line) => (line.key === key ? { ...line, ...fields } : line)));
  }

  const sellableIds = new Set([
    ...context.stock.map((row) => row.productId),
    ...context.units.map((unit) => unit.productId),
  ]);
  // Mismo autocompletado que el resto de los selectores (Ajustes 8): antes se escribía y salían
  // botones debajo, distinto de todo lo demás.
  const available = new Map<string, number>();
  for (const row of context.stock) {
    available.set(row.productId, (available.get(row.productId) ?? 0) + row.qty);
  }
  for (const unit of context.units) {
    available.set(unit.productId, (available.get(unit.productId) ?? 0) + 1);
  }
  const productOptions = Object.values(context.productsById).flatMap((product) => {
    if (!product || !sellableIds.has(product.id)) return [];
    const suggested = context.price(product.id, "good").suggestedCents;
    const qty = available.get(product.id) ?? 0;
    return [
      {
        value: product.id,
        label: product.name,
        description: [
          `${qty} ${qty === 1 ? "disponible" : "disponibles"}`,
          suggested !== null ? formatCents(suggested) : null,
        ]
          .filter(Boolean)
          .join(" · "),
        keywords: product.barcodes,
      },
    ];
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <ScannerInput
          ref={scannerRef}
          className="flex-1"
          onScan={handleScan}
          placeholder="Escanea código o serie"
          aria-label="Escanear código o serie"
        />
        <Button
          type="button"
          variant={mode === "camera" ? "default" : "outline"}
          className="h-12"
          onClick={() => changeMode(mode === "camera" ? "gun" : "camera")}
          aria-label={mode === "camera" ? "Cerrar cámara" : "Escanear con la cámara"}
        >
          <Camera />
          {mode === "camera" ? "Cerrar" : "Escanear"}
        </Button>
      </div>
      {mode === "camera" && (
        <CameraScanner
          onScan={handleScan}
          onClose={() => changeMode("gun")}
          onDenied={(message) => {
            toast.error(message, { duration: 10_000 });
            changeMode("gun");
          }}
        />
      )}
      <Combobox
        value={null}
        onChange={(productId) => productId && apply(addProduct(lines, context, productId))}
        options={productOptions}
        icon={<Plus className="text-muted-foreground" />}
        placeholder="Buscar producto por nombre"
        searchPlaceholder="Nombre, marca, modelo o código"
        emptyText="Nada disponible con eso"
        aria-label="Buscar producto"
        className="h-9"
      />

      {lines.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Escanea o busca lo que se lleva.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lines.map((line) => {
            const available = lineAvailable(context, line);
            const qty = cartLineQty(line, available);
            const price = cartLinePrice(line);
            const units = availableUnits(context, line.productId, line.condition);
            const stockQty = availableQty(context, line.productId, line.condition);
            const publicCents = context.productsById[line.productId]?.publicPriceCents;
            const profit = cartLineProfit(line, qty);
            const conditions = sellableConditions(context, line.productId, line.condition);
            // Escoger el precio a mano (4-dic-2026, pedido de Charly): público, preferente,
            // mayoreo o el de Existencias; "Sugerido" regresa al automático (Fase 27).
            const priceOptions = context.priceOptions?.(line.productId, line.condition) ?? [];
            const currentChoice = lineChoice(line);
            const shortOf = wholesaleShort(line, context);
            return (
              <li
                key={line.key}
                className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-medium text-foreground">{line.productName}</span>
                    <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                      {conditions.length > 1 ? (
                        <Select
                          value={line.condition}
                          onValueChange={(next) =>
                            onChange(
                              changeLineCondition(lines, context, line.key, next as Condition),
                            )
                          }
                        >
                          <SelectTrigger
                            size="sm"
                            className="h-7 text-xs"
                            aria-label={`Calidad de ${line.productName}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {conditions.map((condition) => (
                              <SelectItem key={condition} value={condition}>
                                {CONDITION_LABELS[condition]} ·{" "}
                                <span className="font-mono">
                                  {line.serialized
                                    ? availableUnits(context, line.productId, condition).length
                                    : availableQty(context, line.productId, condition)}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <ConditionBadge condition={line.condition} />
                      )}{" "}
                      hay <span className="font-mono">{available}</span>
                      {publicCents != null && (
                        <>
                          {" "}
                          · público <span className="font-mono">{formatCents(publicCents)}</span>
                        </>
                      )}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Quitar"
                    onClick={() =>
                      onChange(lines.filter((candidate) => candidate.key !== line.key))
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
                {line.serialized && (
                  <div className="flex flex-wrap gap-2">
                    {units.map((unit) => (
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
                  </div>
                )}
                <div className="grid grid-cols-[auto_1fr_auto] items-end gap-2">
                  {line.serialized ? (
                    <span className="pb-2 font-mono text-sm text-foreground">
                      {line.unitIds.length} pza
                    </span>
                  ) : (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        aria-label="Una menos"
                        onClick={() =>
                          patch(line.key, { qty: String(Math.max(1, (Number(line.qty) || 1) - 1)) })
                        }
                      >
                        <Minus />
                      </Button>
                      <Input
                        inputMode="numeric"
                        className="w-14 text-center font-mono"
                        aria-label={`Piezas de ${line.productName}`}
                        aria-invalid={qty === null}
                        value={line.qty}
                        onChange={(event) => patch(line.key, { qty: event.target.value })}
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        aria-label="Una más"
                        disabled={(Number(line.qty) || 0) >= stockQty}
                        onClick={() =>
                          patch(line.key, { qty: String((Number(line.qty) || 0) + 1) })
                        }
                      >
                        <Plus />
                      </Button>
                    </div>
                  )}
                  <Input
                    inputMode="decimal"
                    className="font-mono"
                    placeholder="0.00"
                    aria-label={`Precio de ${line.productName}`}
                    aria-invalid={price === null}
                    value={line.price}
                    onChange={(event) =>
                      patch(line.key, { price: event.target.value, choice: undefined })
                    }
                  />
                  <span className="pb-2 text-right font-mono text-foreground">
                    {formatCents((qty ?? 0) * (price ?? 0))}
                  </span>
                </div>
                {priceOptions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>Precio</span>
                    <Select
                      value={currentChoice}
                      onValueChange={(next) =>
                        onChange(
                          choosePrice(
                            lines,
                            context,
                            line.key,
                            next as PriceChoice | "auto",
                            preferred,
                          ),
                        )
                      }
                    >
                      <SelectTrigger
                        size="sm"
                        className="h-7 text-xs"
                        aria-label={`Qué precio darle a ${line.productName}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Sugerido</SelectItem>
                        {priceOptions.map((option) => (
                          <SelectItem key={option.choice} value={option.choice}>
                            {option.label} ·{" "}
                            <span className="font-mono">{formatCents(option.cents)}</span>
                            {option.minQty != null && (
                              <span className="text-muted-foreground">
                                {" "}
                                (desde <span className="font-mono">{option.minQty}</span>)
                              </span>
                            )}
                          </SelectItem>
                        ))}
                        {currentChoice === "manual" && (
                          <SelectItem value="manual" disabled>
                            Escrito a mano
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {shortOf !== null && (
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <AlertTriangle className="size-3.5" aria-hidden />
                    El mayoreo es desde <span className="font-mono">{shortOf}</span> piezas. Puedes
                    seguir.
                  </p>
                )}
                {line.price === line.autoPrice && line.tier && line.tier !== "base" && (
                  <p className="text-xs text-primary-text">
                    {line.tier === "wholesale" ? "Precio de mayoreo" : "Precio preferente"}
                  </p>
                )}
                {profit !== null && line.costCents != null && (
                  <p
                    className={
                      profit < 0 ? "text-xs text-destructive" : "text-xs text-muted-foreground"
                    }
                  >
                    {profit < 0 ? "Pierdes" : "Ganas"}{" "}
                    <span className="font-mono">{formatCents(Math.abs(profit))}</span>
                    {qty !== null && qty > 1 && (
                      <>
                        {" "}
                        (
                        <span className="font-mono">
                          {formatCents(Math.abs((price ?? 0) - line.costCents))}
                        </span>{" "}
                        c/u)
                      </>
                    )}{" "}
                    · {atMain ? "costo promedio" : "te costó"}{" "}
                    <span className="font-mono">{formatCents(line.costCents)}</span>
                  </p>
                )}
                {belowReference(line) && line.refPriceCents !== null && (
                  <p className="flex items-center gap-1 text-xs text-destructive">
                    <AlertTriangle className="size-3.5" aria-hidden />
                    Por debajo del {refLabel} ({formatCents(line.refPriceCents)}). Puedes seguir.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {totalProfit !== null && (
        <p
          className={
            totalProfit.cents < 0
              ? "flex justify-between gap-2 text-sm text-destructive"
              : "flex justify-between gap-2 text-sm text-muted-foreground"
          }
          aria-live="polite"
        >
          <span>
            {totalProfit.cents < 0 ? "Pierdes en esta venta" : "Ganancia de esta venta"}
            {!totalProfit.complete && " (sin contar lo que no tiene costo)"}
          </span>
          <span className="font-mono text-foreground">{formatCents(totalProfit.cents)}</span>
        </p>
      )}
    </div>
  );
}
