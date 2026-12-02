import { NextResponse } from "next/server";
import { z } from "zod";
import { closeBundle } from "@/entities/purchase-order/server";
import { guardInventory, inventoryErrorResponse } from "../../../_lib/guard";

const bodySchema = z.object({ workspaceId: z.string().min(1), lineId: z.string().min(1) });

/** Prorratea un lote surtido (D-4.2). Sólo admin de la principal: asigna costos. */
export async function POST(
  request: Request,
  context: RouteContext<"/api/inventory/purchase-orders/[orderId]/close-bundle">,
) {
  const { orderId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, ["admin"], {
    module: "purchaseOrders",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await closeBundle(guard.context.db, {
      workspaceId: body.data.workspaceId,
      orderId,
      lineId: body.data.lineId,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST .../close-bundle", error, {
      workspaceId: body.data.workspaceId,
      orderId,
    });
  }
}
