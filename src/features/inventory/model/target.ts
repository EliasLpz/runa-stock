import type { Condition, Unit } from "@/entities/inventory";

/**
 * Sobre qué piezas actúa un diálogo: unidades serializadas (por id) o piezas iguales de un
 * producto en una condición y ubicación (`available` es lo que hay ahí).
 */
export type PieceSelection =
  | { kind: "units"; productName: string; units: Unit[] }
  | {
      kind: "quantity";
      productId: string;
      productName: string;
      condition: Condition;
      locationId: string;
      available: number;
    };

/** Cuerpo `target` de las rutas de inventario. */
export function selectionToTarget(selection: PieceSelection, qty: number) {
  return selection.kind === "units"
    ? { kind: "units" as const, unitIds: selection.units.map((unit) => unit.id) }
    : {
        kind: "quantity" as const,
        productId: selection.productId,
        condition: selection.condition,
        locationId: selection.locationId,
        qty,
      };
}

export function selectionCount(selection: PieceSelection): number {
  return selection.kind === "units" ? selection.units.length : selection.available;
}

/** Cantidad tecleada: entero entre 1 y `max`, o `null`. */
export function parseQty(raw: string, max: number): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const qty = Number(raw.trim());
  return qty >= 1 && qty <= max ? qty : null;
}
