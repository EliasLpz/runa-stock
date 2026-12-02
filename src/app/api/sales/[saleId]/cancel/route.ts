import { NextResponse } from "next/server";
import { z } from "zod";
import { expireCheckout } from "@/entities/payment/server";
import { cancelSale } from "@/entities/sale/server";
import { logger } from "@/shared/lib/logger";
import { guardInventory, inventoryErrorResponse } from "../../../inventory/_lib/guard";
import { canHandleSale } from "../../_lib/access";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  reason: z.string().trim().min(1, "Escribe el motivo").max(500),
});

/** Cancela una venta con movimiento inverso (D-7.6). Admin de la ubicación o de la principal. */
export async function POST(request: Request, context: RouteContext<"/api/sales/[saleId]/cancel">) {
  const { saleId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, [], {
    module: "sales",
    flag: "enableSales",
    deniedMessage: "Sólo el admin cancela ventas",
    authorize: canHandleSale(body.data.workspaceId, saleId, ["admin"]),
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await cancelSale(guard.context.db, {
      workspaceId: body.data.workspaceId,
      saleId,
      reason: body.data.reason,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    // Fase 18: un enlace de cobro abierto se vence (si pagan igual, queda con aviso).
    await expireCheckout(guard.context.db, body.data.workspaceId, {
      kind: "sale",
      id: saleId,
    }).catch((error: unknown) =>
      logger.ignored("sales.cancel.expireCheckout", error, "la venta ya quedó cancelada"),
    );
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/sales/[id]/cancel", error, {
      workspaceId: body.data.workspaceId,
      saleId,
    });
  }
}
