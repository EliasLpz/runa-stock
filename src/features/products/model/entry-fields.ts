import { parsePesosInput } from "@/shared/lib/money";

/** Dónde se da de alta el producto: en una entrada directa o en una línea de orden de compra. */
export type EntryFieldsMode = "entry" | "order";

/** Costo y piezas opcionales del alta en el momento (null si quedó vacío). */
export type EntryFields = { unitCostCents: number | null; qty: number | null };

/**
 * Lee "¿Cuánto te costó cada una?" y "Piezas" del alta en el momento (pedido de Charly,
 * 3-dic-2026). Ambos son opcionales; `error` si alguno no se entiende. Con `qtyFromSerials` (va por
 * unidad en una entrada) las piezas no se piden: salen de las series.
 */
export function parseEntryFields(
  cost: string,
  qty: string,
  qtyFromSerials: boolean,
): { entry: EntryFields; error?: string } {
  const unitCostCents = parsePesosInput(cost);
  if (unitCostCents !== null && (Number.isNaN(unitCostCents) || unitCostCents < 0)) {
    return {
      entry: { unitCostCents: null, qty: null },
      error: "Escribe el costo como 250 o 250.50",
    };
  }
  const trimmed = qty.trim();
  if (qtyFromSerials || trimmed === "") return { entry: { unitCostCents, qty: null } };
  const pieces = Number(trimmed);
  if (!Number.isInteger(pieces) || pieces < 1) {
    return {
      entry: { unitCostCents, qty: null },
      error: "Las piezas van en número entero, de 1 en adelante",
    };
  }
  return { entry: { unitCostCents, qty: pieces } };
}
