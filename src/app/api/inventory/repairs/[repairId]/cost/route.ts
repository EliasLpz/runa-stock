import { NextResponse } from "next/server";
import { z } from "zod";
import { setRepairCost } from "@/entities/inventory/server";
import { guardInventory, inventoryErrorResponse } from "../../../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  costCents: z.number().int().min(0).max(100_000_000),
});

/** Captura o corrige el costo de una reparación ya cerrada. Sólo el admin de la principal. */
export async function POST(
  request: Request,
  context: RouteContext<"/api/inventory/repairs/[repairId]/cost">,
) {
  const { repairId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, ["admin"], {
    module: "repairs",
    flag: null,
    deniedMessage: "Sólo el admin de la bodega principal captura costos",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await setRepairCost(guard.context.db, { ...body.data, repairId });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/inventory/repairs/[id]/cost", error, {
      workspaceId: body.data.workspaceId,
      repairId,
    });
  }
}
