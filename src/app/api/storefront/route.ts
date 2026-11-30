import { NextResponse } from "next/server";
import { z } from "zod";
import { roleAtLocation, type WorkspaceActor } from "@/entities/member/server";
import { saveStorefront, storefrontInputSchema } from "@/entities/storefront/server";
import { guardInventory, inventoryErrorResponse } from "../inventory/_lib/guard";

const bodySchema = z.object({ workspaceId: z.string().min(1), storefront: storefrontInputSchema });

/** Configura la tienda de una ubicación y rehace su vitrina (D-12.4): su admin o ventas (Ajustes 4). */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const message = body.error.issues[0]?.message;
    return NextResponse.json({ error: message ?? "Petición inválida" }, { status: 400 });
  }
  const { locationId } = body.data.storefront;
  const guard = await guardInventory(request, body.data.workspaceId, [], {
    flag: "enableStorefronts",
    deniedMessage: "Sólo admin o ventas de esta ubicación configuran su tienda",
    authorize: async (actor: WorkspaceActor) => {
      const role = roleAtLocation(actor, locationId);
      return role === "admin" || role === "ventas";
    },
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await saveStorefront(guard.context.db, {
      workspaceId: body.data.workspaceId,
      storefront: body.data.storefront,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/storefront", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
