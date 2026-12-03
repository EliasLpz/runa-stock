import { NextResponse } from "next/server";
import { z } from "zod";
import {
  appendRefundLog,
  canActorManagePayments,
  getPaymentProvider,
  loadChargeTarget,
  refundProviderPayment,
  type ChargeTarget,
} from "@/entities/payment/server";
import { REFUND_REASON_MAX } from "@/entities/sale/model/schema";
import { guardInventory } from "../../inventory/_lib/guard";
import { applyAndNotify } from "../_lib/apply";
import { chargeTargetSchema } from "../_lib/charge-target";
import { paymentErrorResponse } from "../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  target: chargeTargetSchema,
  /** El pago (la orden de Mercado Pago), tal como quedó de referencia en el abono. */
  reference: z.string().min(1).max(4000),
  /** `null` = todo lo que queda de ese pago. */
  amountCents: z.number().int().min(1).max(10_000_000_000).nullable(),
  reason: z
    .string()
    .trim()
    .min(3, "Escribe el motivo del reembolso")
    .max(REFUND_REASON_MAX, `El motivo lleva máximo ${REFUND_REASON_MAX} caracteres`),
});

/**
 * "Reembolsar en Mercado Pago" (Fase 22, D-22.1 a D-22.3): devuelve todo o parte de un pago en
 * línea o de terminal. Sólo el admin de la ubicación del documento (D-22.2, como conectar la
 * cuenta). Lo que conteste el proveedor se asienta como cualquier aviso (idempotente) y el motivo
 * queda en `refundLog`.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json(
      { error: body.error.issues[0]?.message ?? "Petición inválida" },
      { status: 400 },
    );
  }
  const { workspaceId, target, reference, amountCents, reason } = body.data;
  let charge: ChargeTarget | null = null;
  const guard = await guardInventory(request, workspaceId, [], {
    module: target.kind === "sale" ? "sales" : "quotations",
    flag: "enableOnlinePayments",
    deniedMessage: "Sólo el admin de esta ubicación reembolsa",
    authorize: async (actor, db) => {
      charge = await loadChargeTarget(db, workspaceId, target);
      if (!charge) return true; // que responda 404 abajo
      return (
        actor.workspace.status === "active" && canActorManagePayments(actor, charge.locationId)
      );
    },
  });
  if (!guard.ok) return guard.response;
  const found = charge as ChargeTarget | null;
  if (!found) {
    return NextResponse.json(
      { error: target.kind === "sale" ? "La venta no existe" : "La cotización no existe" },
      { status: 404 },
    );
  }
  const { db, actorName } = guard.context;
  try {
    const refund = await refundProviderPayment(db, {
      workspaceId,
      target: found,
      reference,
      amountCents,
      resolveProvider: getPaymentProvider,
    });
    const result = await applyAndNotify(db, {
      workspaceId,
      provider: refund.provider.id,
      payment: refund.payment,
    });
    await appendRefundLog(db, found, {
      amountCents: refund.amountCents,
      reference,
      reason,
      byName: actorName,
    });
    return NextResponse.json({ refundedCents: refund.amountCents, outcome: result.outcome });
  } catch (error) {
    return paymentErrorResponse("POST /api/payments/refund", error, { workspaceId });
  }
}
