import type { PAYMENT_ALERT_KINDS } from "@/entities/sale/model/schema";
import type { IntentPayment, PaymentIntent } from "./intent";
import type { NormalizedPayment } from "./provider";

/**
 * La aritmética de `applyPayment`, sin Firestore (D-18.2): qué abono o reembolso deja un pago que
 * el proveedor ya confirmó, a partir de lo que el intento ya tenía registrado. Lo de Firestore
 * (leer, validar el cobrador y escribir en transacción) vive en `api/apply-payment.server.ts`.
 */

export type PaymentAlertKind = (typeof PAYMENT_ALERT_KINDS)[number];

export const PAYMENT_ALERT_LABELS: Record<PaymentAlertKind, string> = {
  overpaid:
    "Pagaron de más en línea. Reembolsa el excedente desde tu cuenta del proveedor; aquí se reflejará solo.",
  paid_while_closed:
    "Llegó un pago en línea a algo que ya estaba cancelado. Reembolsa desde tu cuenta del proveedor.",
  refunded: "Se reembolsó un pago en línea. Revisa si la venta sigue en pie.",
  charged_back:
    "El cliente desconoció un pago en línea (contracargo). El banco retiró el dinero; revisa la venta.",
};

export type IgnoreReason =
  | "reference"
  | "workspace"
  | "intent_missing"
  | "provider"
  | "collector"
  | "amount"
  | "target_missing"
  | "unsupported_target";

export type PaymentEffect = {
  /** Sube a pagado (centavos, ≥ 0). */
  creditCents: number;
  /** Se devuelve (centavos, ≥ 0): reembolso o contracargo (D-P12). */
  debitCents: number;
  /** Lo que el intento guarda de este pago después de aplicarlo. */
  record: IntentPayment;
};

const CREDITABLE = new Set(["approved", "refunded", "charged_back"]);

/**
 * - `approved` por primera vez → abono por el monto.
 * - `refunded` o `charged_back` → se devuelve lo que falte (todo el pago). Si llega antes que el
 *   `approved`, primero se abona y luego se devuelve, para que el historial cuadre.
 * - un reembolso parcial llega como `approved` con `refundedCents` > 0 → se devuelve la diferencia.
 * - `pending`, `rejected`, `cancelled` no mueven dinero.
 */
export function paymentEffect(
  previous: IntentPayment | undefined,
  payment: NormalizedPayment,
  now: number,
): PaymentEffect {
  const creditable = CREDITABLE.has(payment.status);
  const creditCents = creditable && !previous?.credited ? payment.amountCents : 0;
  const credited = Boolean(previous?.credited) || creditable;
  const refundTotal = !credited
    ? 0
    : payment.status === "refunded" || payment.status === "charged_back"
      ? payment.amountCents
      : Math.min(Math.max(0, payment.refundedCents), payment.amountCents);
  const alreadyRefunded = previous?.refundedCents ?? 0;
  const debitCents = Math.max(0, refundTotal - alreadyRefunded);
  return {
    creditCents,
    debitCents,
    record: {
      amountCents: payment.amountCents,
      refundedCents: Math.max(refundTotal, alreadyRefunded),
      status: payment.status,
      credited,
      at: previous?.at ?? payment.approvedAt ?? now,
    },
  };
}

/** Estado del intento después del pago (el último aviso que movió dinero manda). */
export function nextIntentStatus(
  intent: Pick<PaymentIntent, "status">,
  payment: NormalizedPayment,
  effect: PaymentEffect,
): PaymentIntent["status"] {
  if (payment.status === "charged_back") return "charged_back";
  if (payment.status === "refunded") return "refunded";
  if (effect.record.credited) return "approved";
  // OXXO vencido: el enlace ya no sirve. Un rechazo deja reintentar con otra tarjeta.
  if (payment.status === "cancelled" && intent.status === "open") return "expired";
  return intent.status;
}

/** El aviso que queda en la venta o cotización, si hace falta uno. */
export function paymentAlert(input: {
  effect: PaymentEffect;
  payment: NormalizedPayment;
  targetOpen: boolean;
  paidCents: number;
  totalCents: number;
}): PaymentAlertKind | null {
  const { effect, payment, targetOpen, paidCents, totalCents } = input;
  if (effect.debitCents > 0) {
    return payment.status === "charged_back" ? "charged_back" : "refunded";
  }
  if (effect.creditCents > 0 && !targetOpen) return "paid_while_closed";
  if (effect.creditCents > 0 && paidCents > totalCents) return "overpaid";
  return null;
}

/** Estado de cobro del ticket ligado (lo ve el tablero y el seguimiento). */
export type TicketPaymentStatus = "pending" | "partial" | "paid" | "refunded";

export function ticketPaymentStatus(paidCents: number, totalCents: number): TicketPaymentStatus {
  if (paidCents >= totalCents && totalCents > 0) return "paid";
  if (paidCents > 0) return "partial";
  return "refunded";
}
