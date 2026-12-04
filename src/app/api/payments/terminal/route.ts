import { NextResponse } from "next/server";
import { z } from "zod";
import { createTerminalCharge, getPaymentProvider } from "@/entities/payment/server";
import { chargeTargetSchema, guardChargeTarget } from "../_lib/charge-target";
import { paymentErrorResponse } from "../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  target: chargeTargetSchema,
  /** Menos que el saldo para un anticipo; vacío = todo el saldo. */
  amountCents: z.number().int().min(1).max(10_000_000_000).nullable().optional(),
});

/**
 * "Cobrar con terminal" (Fase 21, D-21.4): manda el saldo de una venta o cotización a la terminal
 * Point Smart de su ubicación. El pago se asienta solo con el aviso del proveedor o con "Revisar".
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, target, amountCents } = body.data;
  const guard = await guardChargeTarget(request, workspaceId, target);
  if (!guard.ok) return guard.response;
  const { db, actor, actorName } = guard.context;
  const { charge } = guard;
  try {
    return NextResponse.json(
      await createTerminalCharge(db, {
        workspaceId,
        target: charge,
        amountCents: amountCents ?? null,
        resolveProvider: getPaymentProvider,
        description: `${charge.kind === "sale" ? "Venta" : "Cotización"} ${charge.folio} · ${actor.workspace.name}`,
        actorName,
      }),
    );
  } catch (error) {
    return paymentErrorResponse("POST /api/payments/terminal", error, { workspaceId });
  }
}
