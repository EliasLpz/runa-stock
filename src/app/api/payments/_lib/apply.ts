import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import {
  applyPayment,
  syncTerminalCharge,
  type ApplyPaymentResult,
} from "@/entities/payment/server";
import type { NormalizedPayment, PaymentProviderId } from "@/entities/payment/model/provider";
import { notifyOnlinePayment, notifyTicketCreated } from "@/entities/push/server";
import { sendTicketCustomerEmail } from "@/entities/ticket/server";
import { logger } from "@/shared/lib/logger";

/**
 * `applyPayment`, el estado del cobro con terminal (Fase 21) y, si movió dinero, el aviso push al punto (D-P8). Con un pedido cobrado al pedir,
 * también el aviso del ticket nuevo y el correo al cliente (18.5).
 */
export async function applyAndNotify(
  db: Firestore,
  input: { workspaceId: string; provider: PaymentProviderId; payment: NormalizedPayment },
): Promise<ApplyPaymentResult> {
  const result = await applyPayment(db, input);
  // Fase 21: el cobro con terminal enseña su resultado (después del abono, que lo condiciona).
  try {
    await syncTerminalCharge(db, input);
  } catch (error) {
    // El abono ya quedó; esto sólo es lo que enseña la pantalla.
    logger.serverError("payments.terminal-sync", error, { workspaceId: input.workspaceId });
  }
  if (result.outcome === "ignored") {
    logger.ignored(
      "payments.apply",
      new Error(
        `Pago ${input.payment.externalPaymentId} de ${input.workspaceId}: ${result.reason}`,
      ),
      "un aviso que no cuadra no cambia nada (D-18.4)",
    );
  }
  // Pedido cobrado al pedir (18.5): el ticket nace aquí, con los mismos avisos que el de siempre.
  const newTicketId =
    result.outcome === "applied" || result.outcome === "recorded" ? result.newTicketId : undefined;
  if (newTicketId) {
    await Promise.all([
      notifyTicketCreated(db, input.workspaceId, newTicketId),
      sendTicketCustomerEmail(db, input.workspaceId, newTicketId, "received"),
    ]);
  }
  if (result.outcome === "recorded" && result.cancelledTicketId) {
    await sendTicketCustomerEmail(db, input.workspaceId, result.cancelledTicketId, "cancelled");
  }
  if (result.outcome === "applied") {
    const refund = result.debitCents > 0;
    await notifyOnlinePayment(db, input.workspaceId, result.eventId, {
      locationId: result.locationId,
      amountCents: refund ? result.debitCents : result.creditCents,
      refund,
      folio: result.target.folio,
      path:
        result.target.kind === "sale"
          ? `/ventas/${result.target.id}`
          : `/cotizaciones/${result.target.id}`,
    });
  }
  return result;
}
