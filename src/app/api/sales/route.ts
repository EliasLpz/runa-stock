import { NextResponse } from "next/server";
import { z } from "zod";
import { createSale, saleInputSchema } from "@/entities/sale/server";
import { guardInventory, inventoryErrorResponse } from "../inventory/_lib/guard";
import { canSellAt, SELL_DENIED } from "./_lib/access";

const bodySchema = z.object({ workspaceId: z.string().min(1), sale: saleInputSchema });

/** Venta rápida o normal en la ubicación activa (D-7.1 a D-7.5). */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, [], {
    module: "sales",
    flag: "enableSales",
    deniedMessage: SELL_DENIED,
    authorize: canSellAt(body.data.sale.locationId),
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await createSale(guard.context.db, {
      workspaceId: body.data.workspaceId,
      sale: body.data.sale,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return inventoryErrorResponse("POST /api/sales", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
