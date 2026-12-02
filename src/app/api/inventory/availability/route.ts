import { NextResponse } from "next/server";
import { loadMainAvailability } from "@/entities/inventory/server";
import { guardInventory, inventoryErrorResponse } from "../_lib/guard";

/**
 * Qué hay en la bodega principal, para que un punto sepa qué pedir (Fase 11, D-11.2). Cualquiera
 * con una ubicación activa en la bodega; **sin costos ni precios**, sólo cantidades.
 */
export async function GET(request: Request) {
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (!workspaceId) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, workspaceId, [], {
    module: "requests",
    flag: "enableBranchRequests",
    deniedMessage: "No tienes acceso a esta bodega",
    authorize: async (actor) =>
      actor.isOwner ||
      actor.isPlatformAdmin ||
      Object.keys(actor.access).some((loc) => !actor.suspendedLocations.includes(loc)),
  });
  if (!guard.ok) return guard.response;
  try {
    return NextResponse.json({ items: await loadMainAvailability(guard.context.db, workspaceId) });
  } catch (error) {
    return inventoryErrorResponse("GET /api/inventory/availability", error, { workspaceId });
  }
}
