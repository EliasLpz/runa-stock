import { NextResponse } from "next/server";
import { z } from "zod";
import { purchaseOrderInputSchema, updatePurchaseOrder } from "@/entities/purchase-order/server";
import { guardInventory, inventoryErrorResponse } from "../../_lib/guard";

const bodySchema = z.object({ workspaceId: z.string().min(1), order: purchaseOrderInputSchema });

/** Edita encabezado y líneas de una orden no cerrada (las líneas con piezas no se quitan). */
export async function PATCH(
  request: Request,
  context: RouteContext<"/api/inventory/purchase-orders/[orderId]">,
) {
  const { orderId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json(
      { error: body.error.issues[0]?.message ?? "Petición inválida" },
      { status: 400 },
    );
  }
  const guard = await guardInventory(request, body.data.workspaceId, ["admin"], {
    module: "purchaseOrders",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await updatePurchaseOrder(guard.context.db, {
      workspaceId: body.data.workspaceId,
      orderId,
      order: body.data.order,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("PATCH /api/inventory/purchase-orders/[orderId]", error, {
      workspaceId: body.data.workspaceId,
      orderId,
    });
  }
}
