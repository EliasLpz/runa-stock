import "server-only";
import type { DocumentReference, Firestore } from "firebase-admin/firestore";
import { num, text, type Data } from "@/entities/inventory/server";
import { serverNow } from "@/shared/lib/server-clock";
import {
  nextIntentStatus,
  paymentAlert,
  paymentEffect,
  ticketPaymentStatus,
  type IgnoreReason,
  type PaymentAlertKind,
} from "../model/apply";
import {
  intentDocId,
  intentPaymentSchema,
  paymentEventId,
  parseExternalReference,
  type IntentPayment,
} from "../model/intent";
import {
  PAYMENT_PROVIDER_LABELS,
  type NormalizedPayment,
  type PaymentProviderId,
} from "../model/provider";
import { parseOrderDraft } from "../model/order";
import { POINT_PAYMENT_BY_NAME, terminalPaymentMethod } from "../model/terminal";
import { applyOrderPayment } from "./order.server";

export type ApplyPaymentResult =
  | {
      outcome: "applied";
      creditCents: number;
      debitCents: number;
      alert: PaymentAlertKind | null;
      /** Para el aviso push: dónde cayó y la bitácora (idempotencia del aviso). */
      locationId: string;
      target: { kind: "sale" | "quotation"; id: string; folio: string };
      eventId: string;
      /** Pedido cobrado al pedir (18.5): el ticket que se acaba de levantar, para avisar. */
      newTicketId?: string;
    }
  | { outcome: "recorded"; newTicketId?: string; cancelledTicketId?: string }
  | { outcome: "duplicate" }
  | { outcome: "ignored"; reason: IgnoreReason };

function asPayments(value: unknown): Data[] {
  return Array.isArray(value) ? (value as Data[]) : [];
}

function readIntentPayments(value: unknown): Record<string, IntentPayment> {
  const out: Record<string, IntentPayment> = {};
  if (!value || typeof value !== "object") return out;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const parsed = intentPaymentSchema.safeParse(raw);
    if (parsed.success) out[key] = parsed.data;
  }
  return out;
}

/**
 * El núcleo del cobro en línea (D-18.2): registra en la venta o cotización lo que el proveedor
 * confirmó. No sabe de Mercado Pago ni confía en el webhook: recibe el pago **ya consultado** con
 * el token de la ubicación (D-18.4) y, en una sola transacción:
 *
 * 1. Idempotencia: si `paymentEvents/{provider}_{pago}_{estado}_{reembolsado}` ya existe, nada.
 * 2. Valida: la referencia es de esta bodega y de un intento que existe, del mismo proveedor; el
 *    cobrador es la cuenta conectada de esa ubicación; el monto es el del intento. Si algo no
 *    cuadra no escribe nada (ni la bitácora) y dice por qué.
 * 3. Abona (`online`, `reference` = id del pago, `byName` = el proveedor) o devuelve como abono
 *    negativo (reembolso o contracargo, D-P12). Nunca cancela la venta sola: deja un aviso.
 * 4. Marca el ticket ligado (pagado, parcial, reembolsado) y deja el intento al día.
 *
 * "Avisa y no bloquea": un pago de más o a algo ya cancelado se registra igual (es dinero real) y
 * queda el aviso para que el punto reembolse desde su cuenta.
 */
export async function applyPayment(
  db: Firestore,
  input: { workspaceId: string; provider: PaymentProviderId; payment: NormalizedPayment },
): Promise<ApplyPaymentResult> {
  const { workspaceId, provider, payment } = input;
  const reference = parseExternalReference(payment.externalReference);
  if (!reference) return { outcome: "ignored", reason: "reference" };
  if (reference.workspaceId !== workspaceId) return { outcome: "ignored", reason: "workspace" };

  const root = db.collection("workspaces").doc(workspaceId);
  const intentRef = db
    .collection("paymentIntents")
    .doc(intentDocId(workspaceId, reference.intentId));
  const eventRef = root.collection("paymentEvents").doc(paymentEventId(provider, payment));

  // Cobro al pedir (18.5) sin venta todavía: el pago crea la venta y el ticket del pedido.
  const peek = (await intentRef.get()).data();
  if (peek && (peek.target as Data | undefined)?.kind === "order" && !text(peek.orderSaleId)) {
    if (peek.workspaceId !== workspaceId) return { outcome: "ignored", reason: "workspace" };
    if (peek.provider !== provider) return { outcome: "ignored", reason: "provider" };
    const account = (
      await root.collection("paymentAccounts").doc(String(peek.locationId)).get()
    ).data();
    if (!account || String(account.externalUserId ?? "") !== payment.collectorId) {
      return { outcome: "ignored", reason: "collector" };
    }
    if (payment.amountCents !== num(peek.amountCents)) {
      return { outcome: "ignored", reason: "amount" };
    }
    const draft = parseOrderDraft(peek.orderDraft);
    if (!draft) return { outcome: "ignored", reason: "target_missing" };
    const result = await applyOrderPayment(db, {
      workspaceId,
      provider,
      payment,
      intentId: reference.intentId,
      intentRef,
      intent: peek,
      draft,
    });
    // "retry": otro aviso ya hizo la venta mientras tanto; éste sigue el camino de la venta.
    if (result !== "retry") return result;
  }

  return db.runTransaction<ApplyPaymentResult>(async (transaction) => {
    // ---------------------------------------------------------------- lecturas
    const [eventSnapshot, intentSnapshot] = await Promise.all([
      transaction.get(eventRef),
      transaction.get(intentRef),
    ]);
    if (eventSnapshot.exists) return { outcome: "duplicate" };
    const intent = intentSnapshot.data();
    if (!intentSnapshot.exists || !intent) return { outcome: "ignored", reason: "intent_missing" };
    if (intent.workspaceId !== workspaceId) return { outcome: "ignored", reason: "workspace" };
    if (intent.provider !== provider) return { outcome: "ignored", reason: "provider" };
    const locationId = String(intent.locationId);
    const account = (
      await transaction.get(root.collection("paymentAccounts").doc(locationId))
    ).data();
    if (!account || String(account.externalUserId ?? "") !== payment.collectorId) {
      return { outcome: "ignored", reason: "collector" };
    }
    if (payment.amountCents !== num(intent.amountCents)) {
      return { outcome: "ignored", reason: "amount" };
    }

    let kind = text((intent.target as Data | undefined)?.kind);
    let targetId = text((intent.target as Data | undefined)?.id);
    if (kind === "order") {
      // Pedido cobrado al pedir que ya tiene su venta: lo que siga (reembolsos, otro pago) va ahí.
      targetId = text(intent.orderSaleId);
      kind = targetId ? "sale" : null;
    }
    if (kind !== "sale" && kind !== "quotation") {
      return { outcome: "ignored", reason: "unsupported_target" };
    }
    if (!targetId) return { outcome: "ignored", reason: "target_missing" };

    // A qué documento(s) va el dinero: la venta, la cotización emitida, o la venta de una
    // cotización aprobada con su espejo en la cotización (como `addSalePayment`).
    let saleRef: DocumentReference | null = null;
    let quotationRef: DocumentReference | null = null;
    let sale: Data | undefined;
    let quotation: Data | undefined;
    if (kind === "sale") {
      saleRef = root.collection("sales").doc(targetId);
      sale = (await transaction.get(saleRef)).data();
      if (!sale) return { outcome: "ignored", reason: "target_missing" };
      const fromQuotation = sale.origin === "quotation" ? text(sale.originId) : null;
      if (fromQuotation) {
        quotationRef = root.collection("quotations").doc(fromQuotation);
        quotation = (await transaction.get(quotationRef)).data();
        if (quotation?.saleId !== targetId) quotationRef = null;
      }
    } else {
      quotationRef = root.collection("quotations").doc(targetId);
      quotation = (await transaction.get(quotationRef)).data();
      if (!quotation) return { outcome: "ignored", reason: "target_missing" };
      const linkedSale = quotation.status === "approved" ? text(quotation.saleId) : null;
      if (linkedSale) {
        saleRef = root.collection("sales").doc(linkedSale);
        sale = (await transaction.get(saleRef)).data();
        if (!sale) saleRef = null;
      }
    }
    const main = sale ?? quotation!;
    const ticketId =
      (sale?.origin === "ticket" ? text(sale.originId) : null) ?? text(quotation?.ticketId);
    const ticketDocRef = ticketId ? root.collection("tickets").doc(ticketId) : null;
    const ticket = ticketDocRef ? (await transaction.get(ticketDocRef)).data() : undefined;

    // ---------------------------------------------------------------- cálculo
    const now = serverNow();
    const intentPayments = readIntentPayments(intent.payments);
    const effect = paymentEffect(intentPayments[payment.externalPaymentId], payment, now);
    const moved = effect.creditCents > 0 || effect.debitCents > 0;
    // Fase 21 (D-21.6): lo cobrado con terminal queda como tarjeta, con la orden de referencia.
    const point = intent.channel === "point";
    const label = point ? POINT_PAYMENT_BY_NAME : PAYMENT_PROVIDER_LABELS[provider];
    const method = point ? terminalPaymentMethod(payment.method) : "online";
    const entries: Data[] = [];
    if (effect.creditCents > 0) {
      entries.push({
        at: payment.approvedAt ?? now,
        amountCents: effect.creditCents,
        method,
        byName: label,
        reference: payment.externalPaymentId,
      });
    }
    if (effect.debitCents > 0) {
      entries.push({
        at: now,
        amountCents: -effect.debitCents,
        method,
        byName: label,
        reference: payment.externalPaymentId,
      });
    }
    const delta = effect.creditCents - effect.debitCents;
    const totalCents = num(main.totalCents);
    const paidCents = num(main.paidCents) + delta;
    const targetOpen = sale
      ? sale.status === "completed"
      : quotation?.status === "sent" || quotation?.status === "approved";
    const alert = moved
      ? paymentAlert({ effect, payment, targetOpen, paidCents, totalCents })
      : null;

    // ---------------------------------------------------------------- escrituras
    transaction.set(eventRef, {
      provider,
      externalPaymentId: payment.externalPaymentId,
      status: payment.status,
      amountCents: payment.amountCents,
      refundedCents: payment.refundedCents,
      intentId: reference.intentId,
      locationId,
      outcome: moved ? "applied" : "recorded",
      creditCents: effect.creditCents,
      debitCents: effect.debitCents,
      at: now,
    });
    transaction.update(intentRef, {
      status: nextIntentStatus({ status: intent.status }, payment, effect),
      payments: { ...intentPayments, [payment.externalPaymentId]: effect.record },
      ...(payment.status === "pending" ? { pendingAt: now } : {}),
      updatedAt: now,
    });
    if (!moved) return { outcome: "recorded" };

    const alertField = alert
      ? {
          paymentAlert: {
            kind: alert,
            at: now,
            reference: payment.externalPaymentId,
            amountCents: effect.debitCents || effect.creditCents,
          },
        }
      : {};
    const write = (ref: DocumentReference, data: Data) =>
      transaction.update(ref, {
        paidCents: num(data.paidCents) + delta,
        payments: [...asPayments(data.payments), ...entries],
        ...alertField,
        // Pagado este enlace, ya no se ofrece otra vez (el siguiente cobro hace uno nuevo).
        ...(effect.creditCents > 0 &&
        (data.onlineCheckout as Data | null | undefined)?.intentId === reference.intentId
          ? { onlineCheckout: null }
          : {}),
        updatedAt: now,
      });
    if (saleRef && sale) write(saleRef, sale);
    if (quotationRef && quotation) write(quotationRef, quotation);
    if (ticketDocRef && ticket && ticket.status !== "cancelled") {
      transaction.update(ticketDocRef, {
        payment: {
          status: ticketPaymentStatus(paidCents, totalCents),
          intentId: reference.intentId,
          method,
          updatedAt: now,
        },
        updatedAt: now,
      });
    }
    const shown = saleRef && sale ? { kind: "sale" as const, ref: saleRef, data: sale } : null;
    return {
      outcome: "applied",
      creditCents: effect.creditCents,
      debitCents: effect.debitCents,
      alert,
      locationId,
      target: shown
        ? { kind: "sale", id: shown.ref.id, folio: String(shown.data.folio ?? "") }
        : { kind: "quotation", id: quotationRef!.id, folio: String(quotation?.folio ?? "") },
      eventId: eventRef.id,
    };
  });
}
