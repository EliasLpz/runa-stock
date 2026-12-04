import { NextResponse } from "next/server";
import { z } from "zod";
import { setLineUnitCost } from "@/entities/purchase-order/server";
import { guardInventory, inventoryErrorResponse } from "../../../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  lineId: z.string().min(1),
  unitCostCents: z.number().int().nonnegative().max(1_000_000_000),
});

/**
 * Costo por pieza de una línea desde «Contar y revisar»: sólo el admin de la principal (el que ve
 * costos), como editar la orden.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/inventory/purchase-orders/[orderId]/line-cost">,
) {
  const { orderId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, ["admin"], {
    module: "purchaseOrders",
  });
  if (!guard.ok) return guard.response;
  try {
    return NextResponse.json(
      await setLineUnitCost(guard.context.db, {
        workspaceId: body.data.workspaceId,
        orderId,
        lineId: body.data.lineId,
        unitCostCents: body.data.unitCostCents,
      }),
    );
  } catch (error) {
    return inventoryErrorResponse(
      "POST /api/inventory/purchase-orders/[orderId]/line-cost",
      error,
      {
        workspaceId: body.data.workspaceId,
        orderId,
      },
    );
  }
}
