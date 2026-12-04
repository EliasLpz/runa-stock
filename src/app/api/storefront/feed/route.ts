import { NextResponse } from "next/server";
import { z } from "zod";
import { roleAtLocation, type WorkspaceActor } from "@/entities/member/server";
import { storefrontFeedSummary } from "@/entities/storefront/server";
import { guardInventory, inventoryErrorResponse } from "../../inventory/_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  locationId: z.string().min(1).max(120),
});

/**
 * Cuántos productos de la tienda van al catálogo de Meta y Google y cuántos se quedan fuera por
 * falta de precio o de foto (Fase 23, D-23.3). Lo ven admin y ventas de la ubicación, como la
 * configuración de su tienda.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, locationId } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    module: "storefront",
    flag: "enableStorefronts",
    deniedMessage: "Sólo admin o ventas de esta ubicación ven su catálogo",
    authorize: async (actor: WorkspaceActor) => {
      const role = roleAtLocation(actor, locationId);
      return role === "admin" || role === "ventas";
    },
  });
  if (!guard.ok) return guard.response;
  try {
    return NextResponse.json(
      await storefrontFeedSummary(guard.context.db, workspaceId, locationId),
    );
  } catch (error) {
    return inventoryErrorResponse("POST /api/storefront/feed", error, { workspaceId, locationId });
  }
}
