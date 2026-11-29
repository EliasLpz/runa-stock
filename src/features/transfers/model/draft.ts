import type { Condition, Unit } from "@/entities/inventory";
import type { TransferLineInput } from "@/entities/transfer";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";

/**
 * Una fila del diálogo de asignación: sale de la selección del inventario (o de un borrador). Las
 * series se eligen de `unitOptions`; por cantidad se teclea cuántas.
 */
export type DraftLine = {
  key: string;
  productId: string;
  productName: string;
  condition: Condition;
  serialized: boolean;
  /** Lo que hay en la principal en esa condición. */
  available: number;
  unitOptions: Unit[];
  unitIds: string[];
  qty: string;
  price: string;
  /** El precio lo tecleó la persona (no se sobrescribe con la sugerencia). */
  priceTouched: boolean;
};

export function draftQty(line: DraftLine): number | null {
  if (line.serialized) return line.unitIds.length > 0 ? line.unitIds.length : null;
  if (!/^\d+$/.test(line.qty.trim())) return null;
  const qty = Number(line.qty.trim());
  return qty >= 1 && qty <= Math.max(line.available, 0) ? qty : null;
}

export function draftPrice(line: DraftLine): number | null {
  const cents = parsePesosInput(line.price);
  return cents === null || Number.isNaN(cents) ? null : cents;
}

/** Líneas listas para la ruta, o `null` si alguna está incompleta. */
export function draftToLines(lines: DraftLine[]): TransferLineInput[] | null {
  const result: TransferLineInput[] = [];
  for (const line of lines) {
    const qty = draftQty(line);
    const price = draftPrice(line);
    if (qty === null || price === null) return null;
    result.push({
      productId: line.productId,
      // El inventario no ofrece asignar lo que está en reparación.
      condition: line.condition as TransferLineInput["condition"],
      qty,
      unitIds: line.serialized ? line.unitIds : [],
      branchPriceCents: price,
    });
  }
  return result.length > 0 ? result : null;
}

export function draftTotalCents(lines: DraftLine[]): number {
  return lines.reduce((sum, line) => sum + (draftQty(line) ?? 0) * (draftPrice(line) ?? 0), 0);
}

type SeedContext = {
  productsById: Record<string, { name: string; serialized: boolean } | undefined>;
  stock: Array<{ productId: string; condition: Condition; locationId: string; qty: number }>;
  units: Unit[];
};

/**
 * Filas del diálogo a partir de producto + condición en la bodega principal (D-6.6: se asigna
 * desde la principal). `preset` trae lo de un borrador (cantidad, series y precio).
 */
export function buildDraftLines(
  entries: Array<{
    productId: string;
    condition: Condition;
    preset?: { qty: number; unitIds: string[]; priceCents: number | null };
  }>,
  context: SeedContext,
): DraftLine[] {
  return entries.map((entry, index) => {
    const product = context.productsById[entry.productId];
    const available =
      context.stock.find(
        (row) =>
          row.productId === entry.productId &&
          row.condition === entry.condition &&
          row.locationId === "main",
      )?.qty ?? 0;
    const unitOptions = context.units.filter(
      (unit) =>
        unit.productId === entry.productId &&
        unit.condition === entry.condition &&
        unit.locationId === "main" &&
        unit.status === "in_stock",
    );
    const serialized = product?.serialized === true;
    return {
      key: `${entry.productId}|${entry.condition}|${index}`,
      productId: entry.productId,
      productName: product?.name ?? "Producto",
      condition: entry.condition,
      serialized,
      available,
      unitOptions,
      unitIds: entry.preset?.unitIds ?? (serialized ? unitOptions.map((unit) => unit.id) : []),
      qty: entry.preset ? String(entry.preset.qty) : available > 0 ? String(available) : "",
      // Sin precio en el preset (una solicitud del punto) se usa el sugerido para el punto.
      price:
        entry.preset && entry.preset.priceCents !== null
          ? centsToInput(entry.preset.priceCents)
          : "",
      priceTouched: entry.preset !== undefined && entry.preset.priceCents !== null,
    };
  });
}
