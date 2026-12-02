import { NextResponse } from "next/server";
import { z } from "zod";
import { RECEIVE_CONDITIONS } from "@/entities/inventory/model/schema";
import { unclassifyPieces } from "@/entities/purchase-order/server";
import { guardInventory, inventoryErrorResponse } from "../../../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  lineId: z.string().min(1).max(40),
  productId: z.string().min(1).max(128),
  condition: z.enum(RECEIVE_CONDITIONS),
  qty: z.number().int().min(1).max(10_000),
});

/**
 * Regresa a "por revisar" piezas clasificadas por error (Ajustes 4), mientras la orden siga
 * abierta y las piezas sigan intactas en la principal. Admin u operaciones de la principal.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/inventory/purchase-orders/[orderId]/unclassify">,
) {
  const { orderId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, ["admin", "operaciones"], {
    module: "purchaseOrders",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await unclassifyPieces(guard.context.db, {
      ...body.data,
      orderId,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST .../unclassify", error, {
      workspaceId: body.data.workspaceId,
      orderId,
    });
  }
}
