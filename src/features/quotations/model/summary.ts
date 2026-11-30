import { includedTaxCents } from "@/entities/pdf-settings/model/schema";
import { formatCents } from "@/shared/lib/format";
import type { MoneySummaryRow } from "@/shared/ui/money-summary";

/** Lo que cuesta lo cotizado: `complete` dice si se supo el costo de todas las líneas de producto. */
export type CostEstimate = { cents: number; complete: boolean } | null;

/**
 * El resumen de una cotización o de una venta (Ajustes 8, validado contra el "Resumen matemático"
 * de Runa Forge). Allá el precio se ARMA desde el costo (fabricación → protegido → comercial →
 * impuesto encima); aquí el precio se captura a mano y ya trae el IVA, así que el orden se invierte:
 * subtotal → descuento → total, y del total se desglosa cuánto es IVA y cuánto queda de ganancia.
 *
 * - **IVA**: incluido, sólo se desglosa (`includedTaxCents`). Con tasa 0 no sale.
 * - **Ganancia**: total − costo, igual que en Reportes. Sólo si quien mira puede ver el costo; si
 *   falta el de alguna línea se dice, para que nadie lea una ganancia inflada como si fuera toda.
 */
export function priceSummary(input: {
  subtotalCents: number;
  discountCents: number;
  discountLabel: string;
  totalCents: number;
  taxPct: number;
  cost: CostEstimate;
  /** Lo cobrado, para el saldo (en el detalle; en el editor no hay pagos). */
  paidCents?: number;
}): { rows: MoneySummaryRow[]; total: { label: string; cents: number }; after: MoneySummaryRow[] } {
  const rows: MoneySummaryRow[] = [{ label: "Subtotal", cents: input.subtotalCents }];
  if (input.discountCents > 0) {
    rows.push({ label: input.discountLabel, cents: -input.discountCents, tone: "muted" });
  }
  const after: MoneySummaryRow[] = [];
  const tax = includedTaxCents(input.totalCents, input.taxPct);
  if (tax > 0) {
    after.push({
      label: `IVA incluido (${Number(input.taxPct.toFixed(2))}%)`,
      hint: `Antes de IVA ${formatCents(input.totalCents - tax)}`,
      cents: tax,
      tone: "muted",
    });
  }
  if (input.cost) {
    const profit = input.totalCents - input.cost.cents;
    const margin = input.totalCents > 0 ? Math.round((profit / input.totalCents) * 1000) / 10 : 0;
    after.push({
      label: "Costo",
      hint: input.cost.complete ? null : "Falta el costo de alguna línea",
      cents: input.cost.cents,
      tone: "muted",
    });
    after.push({
      label: profit < 0 ? "Pérdida" : "Ganancia",
      hint: `${margin}% del total${input.cost.complete ? "" : " · parcial"}`,
      cents: profit,
      tone: profit < 0 ? "negative" : "positive",
    });
  }
  if (input.paidCents !== undefined) {
    const balance = Math.max(0, input.totalCents - input.paidCents);
    after.push({ label: "Pagado", cents: input.paidCents });
    after.push({
      label: "Saldo",
      cents: balance,
      tone: balance > 0 ? "negative" : "muted",
    });
  }
  return { rows, total: { label: "Total", cents: input.totalCents }, after };
}
