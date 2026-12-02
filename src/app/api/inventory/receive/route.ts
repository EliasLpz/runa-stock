import { NextResponse } from "next/server";
import { z } from "zod";
import { RECEIVE_CONDITIONS } from "@/entities/inventory/model/schema";
import { receiveIntoOrder } from "@/entities/purchase-order/server";
import { guardInventory, inventoryErrorResponse } from "../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  orderId: z.string().min(1),
  lineId: z.string().min(1),
  productId: z.string().min(1).max(128).nullable().default(null),
  condition: z.enum(RECEIVE_CONDITIONS),
  qty: z.number().int().min(1).max(10_000).default(1),
  serial: z.string().max(200).nullable().default(null),
});

/**
 * Recibe una pieza (o N iguales) de una orden de compra en la bodega principal (D-4.4). Admin u
 * operaciones de la principal: operaciones recibe sin ver costos (la respuesta no los trae).
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, ["admin", "operaciones"], {
    module: "purchaseOrders",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await receiveIntoOrder(guard.context.db, {
      ...body.data,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return inventoryErrorResponse("POST /api/inventory/receive", error, {
      workspaceId: body.data.workspaceId,
      orderId: body.data.orderId,
    });
  }
}
