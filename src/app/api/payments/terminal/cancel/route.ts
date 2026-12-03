import { NextResponse } from "next/server";
import { z } from "zod";
import { getPaymentProvider, cancelTerminalCharge } from "@/entities/payment/server";
import { applyAndNotify } from "../../_lib/apply";
import { chargeTargetSchema, guardChargeTarget } from "../../_lib/charge-target";
import { paymentErrorResponse } from "../../_lib/guard";

const bodySchema = z.object({ workspaceId: z.string().min(1), target: chargeTargetSchema });

/**
 * "Cancelar" el cobro en la terminal (Fase 21, D-21.5): lo cancela en el proveedor, también si ya
 * llegó a la terminal, y aplica lo que diga la orden (si se pagó en ese instante, se registra).
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, target } = body.data;
  const guard = await guardChargeTarget(request, workspaceId, target);
  if (!guard.ok) return guard.response;
  const { db } = guard.context;
  try {
    const { payment, provider } = await cancelTerminalCharge(db, {
      workspaceId,
      target: guard.charge,
      resolveProvider: getPaymentProvider,
    });
    const result = await applyAndNotify(db, { workspaceId, provider: provider.id, payment });
    return NextResponse.json({ status: payment.status, outcome: result.outcome });
  } catch (error) {
    return paymentErrorResponse("POST /api/payments/terminal/cancel", error, { workspaceId });
  }
}
