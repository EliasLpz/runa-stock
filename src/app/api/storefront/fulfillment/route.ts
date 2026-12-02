import { NextResponse } from "next/server";
import { z } from "zod";
import { roleAtLocation, type WorkspaceActor } from "@/entities/member/server";
import { fulfillmentInputSchema, saveFulfillment } from "@/entities/storefront/server";
import { guardInventory, inventoryErrorResponse } from "../../inventory/_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  fulfillment: fulfillmentInputSchema,
});

/**
 * Ajustes → Entrega (Fase 18.4, D-P10): recoger en tienda, envío y su costo. Admin o ventas de esa
 * ubicación, como la tienda. Va con la bandera de cobro en línea mientras dura el piloto (D-18.9).
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const message = body.error.issues[0]?.message;
    return NextResponse.json({ error: message ?? "Petición inválida" }, { status: 400 });
  }
  const { locationId } = body.data.fulfillment;
  const guard = await guardInventory(request, body.data.workspaceId, [], {
    module: "storefront",
    flag: "enableOnlinePayments",
    deniedMessage: "Sólo admin o ventas de esta ubicación configuran su entrega",
    authorize: async (actor: WorkspaceActor) => {
      const role = roleAtLocation(actor, locationId);
      return role === "admin" || role === "ventas";
    },
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await saveFulfillment(guard.context.db, {
      workspaceId: body.data.workspaceId,
      fulfillment: body.data.fulfillment,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/storefront/fulfillment", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
