import { NextResponse } from "next/server";
import { z } from "zod";
import { createPurchaseOrder, purchaseOrderInputSchema } from "@/entities/purchase-order/server";
import { guardInventory, inventoryErrorResponse } from "../_lib/guard";

const bodySchema = z.object({ workspaceId: z.string().min(1), order: purchaseOrderInputSchema });

/** Alta de una orden de compra en borrador (sólo admin de la principal: lleva costos). */
export async function POST(request: Request) {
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
    const result = await createPurchaseOrder(guard.context.db, {
      workspaceId: body.data.workspaceId,
      order: body.data.order,
      actorUid: guard.context.uid,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return inventoryErrorResponse("POST /api/inventory/purchase-orders", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
