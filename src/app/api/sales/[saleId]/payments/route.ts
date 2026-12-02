import { NextResponse } from "next/server";
import { z } from "zod";
import { MANUAL_PAYMENT_METHODS, paymentReferenceInputSchema } from "@/entities/sale/model/schema";
import { addSalePayment } from "@/entities/sale/server";
import { guardInventory, inventoryErrorResponse } from "../../../inventory/_lib/guard";
import { canHandleSale } from "../../_lib/access";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  amountCents: z.number().int().min(1).max(10_000_000_000),
  method: z.enum(MANUAL_PAYMENT_METHODS),
  reference: paymentReferenceInputSchema,
});

/** Abono a una venta con saldo pendiente: quien vende en esa ubicación. */
export async function POST(
  request: Request,
  context: RouteContext<"/api/sales/[saleId]/payments">,
) {
  const { saleId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, [], {
    module: "sales",
    flag: "enableSales",
    deniedMessage: "Sólo admin o ventas de esa ubicación cobran",
    authorize: canHandleSale(body.data.workspaceId, saleId, ["admin", "ventas"]),
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await addSalePayment(guard.context.db, {
      workspaceId: body.data.workspaceId,
      saleId,
      amountCents: body.data.amountCents,
      method: body.data.method,
      reference: body.data.reference,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/sales/[id]/payments", error, {
      workspaceId: body.data.workspaceId,
      saleId,
    });
  }
}
