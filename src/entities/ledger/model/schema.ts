import { z } from "zod";

/**
 * Cuenta corriente del punto (§4.7, Fase 9): libro inmutable de cargos, pagos y ajustes en
 * centavos. Saldo = Σ cargos + Σ ajustes − Σ pagos. Una corrección es un ajuste, nunca una edición.
 */
export const LEDGER_ENTRY_TYPES = ["charge", "payment", "adjustment"] as const;
export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

export const LEDGER_ENTRY_LABELS: Record<LedgerEntryType, string> = {
  charge: "Cargo",
  payment: "Pago",
  adjustment: "Ajuste",
};

export const LEDGER_REF_TYPES = ["transfer", "transfer_return", "sale", "manual"] as const;
export type LedgerRefType = (typeof LEDGER_REF_TYPES)[number];

export const ledgerEntrySchema = z.object({
  id: z.string(),
  branchId: z.string(),
  type: z.enum(LEDGER_ENTRY_TYPES),
  /** Siempre entero; un ajuste puede ser negativo (a favor del punto). */
  amountCents: z.number().int(),
  refType: z.enum(LEDGER_REF_TYPES),
  refId: z.string().nullable(),
  note: z.string().nullable(),
  actorUid: z.string(),
  actorName: z.string().nullable(),
  at: z.number(),
});
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;

/** Efecto de un asiento en el saldo (lo que el punto debe). */
export function ledgerEffect(entry: Pick<LedgerEntry, "type" | "amountCents">): number {
  return entry.type === "payment" ? -entry.amountCents : entry.amountCents;
}
