import type { PaymentMethod, SalePayment } from "@/entities/sale/model/schema";
import { PAYMENT_PROVIDER_LABELS } from "./provider";
import { POINT_PAYMENT_BY_NAME } from "./terminal";

/** Los nombres con que `applyPayment` firma los abonos del proveedor (en línea y terminal). */
const PROVIDER_NAMES = new Set<string>([
  ...Object.values(PAYMENT_PROVIDER_LABELS),
  POINT_PAYMENT_BY_NAME,
]);

export type RefundablePayment = {
  reference: string;
  byName: string;
  method: PaymentMethod;
  at: number;
  paidCents: number;
  refundedCents: number;
  remainingCents: number;
};

/**
 * Pagos del proveedor que todavía se pueden reembolsar desde Runa (Fase 22): los abonos que asentó
 * el cobro en línea o la terminal, agrupados por su referencia (la orden), menos lo ya devuelto. El
 * servidor vuelve a revisar contra el intento; esto sólo decide qué ofrecer.
 */
export function refundablePayments(payments: SalePayment[]): RefundablePayment[] {
  const groups = new Map<string, RefundablePayment>();
  for (const payment of payments) {
    if (!payment.reference || !payment.byName || !PROVIDER_NAMES.has(payment.byName)) continue;
    if (payment.method !== "online" && payment.method !== "card") continue;
    const group = groups.get(payment.reference) ?? {
      reference: payment.reference,
      byName: payment.byName,
      method: payment.method,
      at: payment.at,
      paidCents: 0,
      refundedCents: 0,
      remainingCents: 0,
    };
    if (payment.amountCents >= 0) group.paidCents += payment.amountCents;
    else group.refundedCents += -payment.amountCents;
    group.remainingCents = Math.max(0, group.paidCents - group.refundedCents);
    groups.set(payment.reference, group);
  }
  return [...groups.values()].filter((group) => group.remainingCents > 0);
}
