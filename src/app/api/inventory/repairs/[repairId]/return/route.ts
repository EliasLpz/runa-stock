import { NextResponse } from "next/server";
import { z } from "zod";
import { REPAIR_RETURN_CONDITIONS } from "@/entities/inventory/model/schema";
import { returnFromRepair } from "@/entities/inventory/server";
import { roleAtLocation } from "@/entities/member/server";
import { guardInventory, inventoryErrorResponse } from "../../../_lib/guard";
import { INVENTORY_DENIED, INVENTORY_ROLES, optionalNotes } from "../../../_lib/schemas";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  outcome: z.enum(["back", "lost"]),
  resultCondition: z.enum(REPAIR_RETURN_CONDITIONS).nullable().default(null),
  costCents: z.number().int().min(0).max(100_000_000).nullable().default(null),
  notes: optionalNotes,
});

/**
 * Cierra una reparación: regresa a la principal con su condición o se pierde (baja). Admin u
 * operaciones; el costo de la reparación sólo lo captura el admin (operaciones no ve costos).
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/inventory/repairs/[repairId]/return">,
) {
  const { repairId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, INVENTORY_ROLES, {
    module: "repairs",
    flag: null,
    deniedMessage: INVENTORY_DENIED,
  });
  if (!guard.ok) return guard.response;
  if (body.data.costCents !== null && roleAtLocation(guard.context.actor, "main") !== "admin") {
    return NextResponse.json(
      { error: "Sólo el admin de la bodega principal captura el costo de la reparación" },
      { status: 403 },
    );
  }
  try {
    const result = await returnFromRepair(guard.context.db, {
      ...body.data,
      repairId,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/inventory/repairs/[id]/return", error, {
      workspaceId: body.data.workspaceId,
      repairId,
    });
  }
}
