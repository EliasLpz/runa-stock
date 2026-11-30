import type { ReceiveCondition } from "@/entities/inventory";
import { parsePesosInput } from "@/shared/lib/money";

/** Renglón del formulario de entrada de inventario (Ajustes 2). */
export type EntryDraft = {
  key: string;
  productId: string;
  serialized: boolean;
  condition: ReceiveCondition;
  qty: string;
  /** Una serie por renglón (o separadas por coma o espacio). */
  serials: string;
  cost: string;
};

export function splitSerials(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(/[\s,;]+/)
        .map((serial) => serial.trim())
        .filter(Boolean),
    ),
  ];
}

export function draftPieces(draft: EntryDraft): number {
  if (draft.serialized) return splitSerials(draft.serials).length;
  const qty = Number(draft.qty);
  return Number.isInteger(qty) && qty > 0 ? qty : 0;
}

export type EntryLinePayload = {
  productId: string;
  condition: ReceiveCondition;
  qty: number;
  serials: string[];
  unitCostCents: number | null;
};

/** Valida los renglones y los deja listos para `/api/inventory/entry`. El primer error gana. */
export function draftsToLines(
  drafts: EntryDraft[],
  nameOf: (productId: string) => string,
): { lines: EntryLinePayload[]; error: string | null } {
  const lines: EntryLinePayload[] = [];
  for (const draft of drafts) {
    const name = nameOf(draft.productId);
    if (draftPieces(draft) === 0) {
      return {
        lines: [],
        error: draft.serialized
          ? `Captura las series de “${name}”`
          : `Pon una cantidad entera en “${name}”`,
      };
    }
    const cost = parsePesosInput(draft.cost);
    if (Number.isNaN(cost)) return { lines: [], error: `Costo inválido en “${name}”` };
    lines.push({
      productId: draft.productId,
      condition: draft.condition,
      qty: draft.serialized ? 1 : Number(draft.qty),
      serials: draft.serialized ? splitSerials(draft.serials) : [],
      unitCostCents: cost,
    });
  }
  if (lines.length === 0) return { lines, error: "Agrega al menos un producto" };
  return { lines, error: null };
}
