import type { Condition } from "@/entities/inventory/model/schema";
import type { PriceTier } from "@/entities/product-pricing";
import {
  duplicateProductLine,
  quotationTotals,
  type Quotation,
  type QuotationLineInput,
} from "@/entities/quotation/model/schema";
import { centsToInput, parsePesosInput } from "@/shared/lib/money";

/**
 * Líneas del editor de cotización: de catálogo (con condición) o libres. Cantidad y precio se
 * capturan como texto (pesos) y viajan en centavos.
 */
export type EditorLine =
  | {
      key: string;
      kind: "product";
      productId: string;
      name: string;
      condition: Condition;
      qty: string;
      price: string;
      /** Referencia (D-7.2) para avisar si se cotiza por debajo. */
      refPriceCents: number | null;
      /** El último precio que puso el sistema (Fase 27); escrito a mano, ya no se cambia solo. */
      autoPrice?: string;
      /** Qué precio sugirió: el de siempre, el preferente o el de mayoreo. */
      tier?: PriceTier;
    }
  | { key: string; kind: "free"; description: string; qty: string; price: string };

let counter = 0;
export function newKey(): string {
  counter += 1;
  return `l${Date.now().toString(36)}${counter}`;
}

export function lineQty(line: EditorLine): number | null {
  if (!/^\d+$/.test(line.qty.trim())) return null;
  const qty = Number(line.qty.trim());
  return qty >= 1 && qty <= 10_000 ? qty : null;
}

export function linePrice(line: EditorLine): number | null {
  const cents = parsePesosInput(line.price);
  return cents === null || Number.isNaN(cents) ? null : cents;
}

export function belowReference(line: EditorLine): boolean {
  if (line.kind !== "product" || line.refPriceCents === null) return false;
  const price = linePrice(line);
  return price !== null && price < line.refPriceCents;
}

/** Líneas listas para `/api/quotations`, o `null` si alguna está incompleta o repetida. */
export function editorToLines(lines: EditorLine[]): QuotationLineInput[] | null {
  const result: QuotationLineInput[] = [];
  for (const line of lines) {
    const qty = lineQty(line);
    const unitPriceCents = linePrice(line);
    if (qty === null || unitPriceCents === null) return null;
    if (line.kind === "free") {
      if (!line.description.trim()) return null;
      result.push({ kind: "free", description: line.description.trim(), qty, unitPriceCents });
    } else {
      result.push({
        kind: "product",
        productId: line.productId,
        condition: line.condition as Exclude<Condition, "in_repair">,
        qty,
        unitPriceCents,
      });
    }
  }
  if (result.length === 0 || duplicateProductLine(result)) return null;
  return result;
}

export function editorTotals(lines: EditorLine[], discountCents: number) {
  return quotationTotals(
    lines.map((line) => ({ qty: lineQty(line) ?? 0, unitPriceCents: linePrice(line) ?? 0 })),
    discountCents,
  );
}

/** Un borrador guardado, de vuelta al editor. */
export function fromQuotation(
  quotation: Quotation,
  refOf: (productId: string, condition: Condition) => number | null,
): EditorLine[] {
  return quotation.lines.map((line) =>
    line.kind === "product" && line.productId && line.condition
      ? {
          key: newKey(),
          kind: "product",
          productId: line.productId,
          name: line.description,
          condition: line.condition,
          qty: String(line.qty),
          price: centsToInput(line.unitPriceCents),
          refPriceCents: refOf(line.productId, line.condition),
        }
      : {
          key: newKey(),
          kind: "free",
          description: line.description,
          qty: String(line.qty),
          price: centsToInput(line.unitPriceCents),
        },
  );
}

/**
 * Qué falta para aprobar en la ubicación (D-8.3): por cantidad, cuántas piezas no hay (se avisa y
 * se sigue); por serie, que se elijan tantas como piezas.
 */
export function approvalShortages(
  quotation: Pick<Quotation, "lines">,
  available: (productId: string, condition: Condition) => number,
): Array<{ lineId: string; description: string; missing: number }> {
  return quotation.lines.flatMap((line) => {
    if (line.kind !== "product" || !line.productId || !line.condition || line.serialized) {
      return [];
    }
    const missing = line.qty - Math.max(0, available(line.productId, line.condition));
    return missing > 0 ? [{ lineId: line.lineId, description: line.description, missing }] : [];
  });
}

export type EditorShortage = {
  productId: string;
  condition: Condition;
  name: string;
  required: number;
  available: number;
  missing: number;
};

/**
 * Lo que no alcanza mientras se cotiza (Runa Forge, "avisa y se aparta"): por producto y condición,
 * cuántas piezas pide el borrador contra las que hay en la ubicación. Es sólo informativo: la misma
 * cuenta vuelve a salir al aprobar (`approvalShortages`), que es cuando se descuenta.
 */
export function editorShortages(
  lines: EditorLine[],
  available: (productId: string, condition: Condition) => number,
): EditorShortage[] {
  const wanted = new Map<string, EditorShortage>();
  for (const line of lines) {
    if (line.kind !== "product") continue;
    const qty = lineQty(line);
    if (qty === null) continue;
    const key = `${line.productId}|${line.condition}`;
    const current = wanted.get(key);
    if (current) {
      current.required += qty;
    } else {
      wanted.set(key, {
        productId: line.productId,
        condition: line.condition,
        name: line.name,
        required: qty,
        available: Math.max(0, available(line.productId, line.condition)),
        missing: 0,
      });
    }
  }
  return [...wanted.values()].flatMap((entry) => {
    const missing = entry.required - entry.available;
    return missing > 0 ? [{ ...entry, missing }] : [];
  });
}

type SuggestPrice = (
  productId: string,
  condition: Condition,
  options: { qty?: number; preferred?: boolean },
) => { suggestedCents: number | null; tier?: PriceTier };

/**
 * Vuelve a sugerir el precio de las líneas de catálogo que nadie tocó (Fase 27): al cambiar las
 * piezas (mayoreo), la condición o el cliente (preferente). Regresa el mismo arreglo si nada cambió.
 */
export function repriceEditorLines(
  lines: EditorLine[],
  suggest: SuggestPrice,
  preferred: boolean,
): EditorLine[] {
  let changed = false;
  const next = lines.map((line) => {
    if (line.kind !== "product" || line.autoPrice === undefined || line.price !== line.autoPrice) {
      return line;
    }
    const { suggestedCents, tier } = suggest(line.productId, line.condition, {
      qty: lineQty(line) ?? 1,
      preferred,
    });
    const price = centsToInput(suggestedCents);
    if (price === line.price && tier === line.tier) return line;
    changed = true;
    return { ...line, price, autoPrice: price, tier };
  });
  return changed ? next : lines;
}
