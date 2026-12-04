import { NextResponse } from "next/server";
import { z } from "zod";
import { getPaymentProvider, refreshTerminalCharge } from "@/entities/payment/server";
import { applyAndNotify } from "../../_lib/apply";
import { chargeTargetSchema, guardChargeTarget } from "../../_lib/charge-target";
import { paymentErrorResponse } from "../../_lib/guard";

const bodySchema = z.object({ workspaceId: z.string().min(1), target: chargeTargetSchema });

/**
 * "Revisar" el cobro en la terminal (Fase 21, D-21.5): consulta la orden ahora, por si el aviso del
 * proveedor tarda, y la aplica igual que el webhook (idempotente).
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, target } = body.data;
  const guard = await guardChargeTarget(request, workspaceId, target);
  if (!guard.ok) return guard.response;
  const { db } = guard.context;
  try {
    const { payment, provider } = await refreshTerminalCharge(db, {
      workspaceId,
      target: guard.charge,
      resolveProvider: getPaymentProvider,
    });
    const result = await applyAndNotify(db, { workspaceId, provider: provider.id, payment });
    return NextResponse.json({ status: payment.status, outcome: result.outcome });
  } catch (error) {
    return paymentErrorResponse("POST /api/payments/terminal/refresh", error, { workspaceId });
  }
}
