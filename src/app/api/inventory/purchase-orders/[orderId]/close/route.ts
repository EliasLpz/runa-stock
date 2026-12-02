import { NextResponse } from "next/server";
import { z } from "zod";
import { closePurchaseOrder } from "@/entities/purchase-order/server";
import { guardInventory, inventoryErrorResponse } from "../../../_lib/guard";

const bodySchema = z.object({ workspaceId: z.string().min(1) });

/** Cierra la orden (todos los lotes prorrateados). Sólo admin de la principal. */
export async function POST(
  request: Request,
  context: RouteContext<"/api/inventory/purchase-orders/[orderId]/close">,
) {
  const { orderId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, ["admin"], {
    module: "purchaseOrders",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await closePurchaseOrder(guard.context.db, {
      workspaceId: body.data.workspaceId,
      orderId,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST .../close", error, {
      workspaceId: body.data.workspaceId,
      orderId,
    });
  }
}
