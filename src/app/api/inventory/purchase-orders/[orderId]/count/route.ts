import { NextResponse } from "next/server";
import { z } from "zod";
import { setPendingCount } from "@/entities/purchase-order/server";
import { guardInventory, inventoryErrorResponse } from "../../../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  lineId: z.string().min(1).max(40),
  productId: z.string().min(1).max(128),
  qty: z.number().int().min(0).max(100_000).optional(),
  delta: z.number().int().min(-10_000).max(10_000).optional(),
});

/**
 * Cuenta lo que llegó (Ajustes 4): fija cuántas piezas de un producto hay "por revisar" en una
 * línea. No toca el inventario. Admin u operaciones de la principal. Apunta quién contó (Ajustes
 * 10); la pantalla manda `delta` para que varios cuenten a la vez sin pisarse.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/inventory/purchase-orders/[orderId]/count">,
) {
  const { orderId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success || (body.data.qty === undefined) === (body.data.delta === undefined)) {
    return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  }
  const guard = await guardInventory(request, body.data.workspaceId, ["admin", "operaciones"], {
    module: "purchaseOrders",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await setPendingCount(guard.context.db, {
      ...body.data,
      orderId,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST .../count", error, {
      workspaceId: body.data.workspaceId,
      orderId,
    });
  }
}
