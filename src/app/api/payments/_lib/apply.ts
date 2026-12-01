import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { applyPayment, type ApplyPaymentResult } from "@/entities/payment/server";
import type { NormalizedPayment, PaymentProviderId } from "@/entities/payment";
import { notifyOnlinePayment } from "@/entities/push/server";
import { logger } from "@/shared/lib/logger";

/** `applyPayment` y, si movió dinero, el aviso push al punto (D-P8). */
export async function applyAndNotify(
  db: Firestore,
  input: { workspaceId: string; provider: PaymentProviderId; payment: NormalizedPayment },
): Promise<ApplyPaymentResult> {
  const result = await applyPayment(db, input);
  if (result.outcome === "ignored") {
    logger.ignored(
      "payments.apply",
      new Error(
        `Pago ${input.payment.externalPaymentId} de ${input.workspaceId}: ${result.reason}`,
      ),
      "un aviso que no cuadra no cambia nada (D-18.4)",
    );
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
