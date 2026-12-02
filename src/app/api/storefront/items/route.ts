import { NextResponse } from "next/server";
import { z } from "zod";
import { roleAtLocation, type WorkspaceActor } from "@/entities/member/server";
import { setStorefrontItems, storefrontItemsInputSchema } from "@/entities/storefront/server";
import { guardInventory, inventoryErrorResponse } from "../../inventory/_lib/guard";

const bodySchema = z.object({ workspaceId: z.string().min(1), items: storefrontItemsInputSchema });

/**
 * Qué sale en la tienda de una ubicación (séptima tanda): el punto lo marca en Existencias y la
 * principal también ahí (Ajustes 9), por calidad. Admin o ventas de esa ubicación, igual que configurar la tienda.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { locationId } = body.data.items;
  const guard = await guardInventory(request, body.data.workspaceId, [], {
    module: "storefront",
    flag: "enableStorefronts",
    deniedMessage: "Sólo admin o ventas de esta ubicación deciden qué sale en su tienda",
    authorize: async (actor: WorkspaceActor) => {
      const role = roleAtLocation(actor, locationId);
      return role === "admin" || role === "ventas";
    },
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await setStorefrontItems(guard.context.db, {
      workspaceId: body.data.workspaceId,
      items: body.data.items,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/storefront/items", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
