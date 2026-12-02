import { NextResponse } from "next/server";
import { z } from "zod";
import { RECEIVE_CONDITIONS } from "@/entities/inventory/model/schema";
import { classifyPending } from "@/entities/purchase-order/server";
import { guardInventory, inventoryErrorResponse } from "../../../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  lineId: z.string().min(1).max(40),
  productId: z.string().min(1).max(128),
  groups: z
    .array(
      z.object({ condition: z.enum(RECEIVE_CONDITIONS), qty: z.number().int().min(0).max(10_000) }),
    )
    .max(RECEIVE_CONDITIONS.length)
    .default([]),
  units: z
    .array(z.object({ condition: z.enum(RECEIVE_CONDITIONS), serial: z.string().min(1).max(200) }))
    .max(100)
    .default([]),
});

/**
 * Clasifica piezas contadas (Ajustes 4): salen de "por revisar" y entran al inventario de la
 * principal con su condición. Admin u operaciones de la principal (la respuesta no trae costos).
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/inventory/purchase-orders/[orderId]/classify">,
) {
  const { orderId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, ["admin", "operaciones"], {
    module: "purchaseOrders",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await classifyPending(guard.context.db, {
      ...body.data,
      orderId,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST .../classify", error, {
      workspaceId: body.data.workspaceId,
      orderId,
    });
  }
}
