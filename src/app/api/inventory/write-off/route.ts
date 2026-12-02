import { NextResponse } from "next/server";
import { z } from "zod";
import { writeOffPieces } from "@/entities/inventory/server";
import { guardInventory, inventoryErrorResponse } from "../_lib/guard";
import { INVENTORY_DENIED, INVENTORY_ROLES, pieceTargetSchema } from "../_lib/schemas";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  target: pieceTargetSchema,
  reason: z.string().trim().min(3).max(300),
});

/** Baja definitiva con motivo (D-5.4). Admin u operaciones de la principal. */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Escribe el motivo de la baja" }, { status: 400 });
  }
  const guard = await guardInventory(request, body.data.workspaceId, INVENTORY_ROLES, {
    module: "inventoryGlobal",
    flag: null,
    deniedMessage: INVENTORY_DENIED,
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await writeOffPieces(guard.context.db, {
      ...body.data,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/inventory/write-off", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
