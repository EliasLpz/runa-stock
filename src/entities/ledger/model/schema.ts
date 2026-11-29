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

/** Cómo pagó el punto (abonos de la Fase 9). */
export const LEDGER_PAYMENT_METHODS = ["cash", "card", "transfer", "other"] as const;
export type LedgerPaymentMethod = (typeof LEDGER_PAYMENT_METHODS)[number];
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
  method: z.enum(LEDGER_PAYMENT_METHODS).nullable().optional(),
  actorUid: z.string(),
  actorName: z.string().nullable(),
  at: z.number(),
});
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;

/** Efecto de un asiento en el saldo (lo que el punto debe). */
export function ledgerEffect(entry: Pick<LedgerEntry, "type" | "amountCents">): number {
  return entry.type === "payment" ? -entry.amountCents : entry.amountCents;
}

/** Saldo denormalizado de un punto (`branchBalances/{branchId}`, D-9.2): lo mantiene el servidor. */
export const branchBalanceSchema = z.object({
  branchId: z.string(),
  balanceCents: z.number().int(),
  chargesCents: z.number().int(),
  paymentsCents: z.number().int(),
  adjustmentsCents: z.number().int(),
  updatedAt: z.number().nullable(),
});
export type BranchBalance = z.infer<typeof branchBalanceSchema>;

export type Aging = {
  balanceCents: number;
  /** Fecha del cargo más viejo que sigue sin pagar (FIFO), o `null` si no debe. */
  oldestUnpaidAt: number | null;
  /** Lo que se debe por antigüedad del cargo: 0–30, 31–60, 61–90 y más de 90 días. */
  buckets: [number, number, number, number];
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Antigüedad del saldo: pagos y ajustes a favor saldan los cargos más viejos primero (FIFO); lo
 * que queda se reparte por la edad de su cargo. Un saldo a favor del punto no tiene antigüedad.
 */
export function ledgerAging(
  entries: Array<Pick<LedgerEntry, "type" | "amountCents" | "at">>,
  now: number,
): Aging {
  const sorted = [...entries].sort((a, b) => a.at - b.at);
  const open: Array<{ at: number; cents: number }> = [];
  let credit = 0;
  for (const entry of sorted) {
    const effect = ledgerEffect(entry);
    if (effect > 0) {
      let cents = effect;
      const used = Math.min(credit, cents);
      credit -= used;
      cents -= used;
      if (cents > 0) open.push({ at: entry.at, cents });
    } else if (effect < 0) {
      let left = -effect;
      while (left > 0 && open.length > 0) {
        const take = Math.min(left, open[0].cents);
        open[0].cents -= take;
        left -= take;
        if (open[0].cents === 0) open.shift();
      }
      credit += left;
    }
  }
  const buckets: [number, number, number, number] = [0, 0, 0, 0];
  for (const item of open) {
    const days = Math.floor((now - item.at) / DAY_MS);
    const index = days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3;
    buckets[index] += item.cents;
  }
  const owed = open.reduce((sum, item) => sum + item.cents, 0);
  return {
    balanceCents: owed - credit,
    oldestUnpaidAt: open[0]?.at ?? null,
    buckets,
  };
}
