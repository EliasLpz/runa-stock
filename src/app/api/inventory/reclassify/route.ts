import { NextResponse } from "next/server";
import { z } from "zod";
import { RECLASSIFY_CONDITIONS } from "@/entities/inventory/model/schema";
import { reclassifyPieces } from "@/entities/inventory/server";
import { guardInventory, inventoryErrorResponse } from "../_lib/guard";
import {
  INVENTORY_DENIED,
  INVENTORY_ROLES,
  optionalNotes,
  pieceTargetSchema,
} from "../_lib/schemas";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  target: pieceTargetSchema,
  toCondition: z.enum(RECLASSIFY_CONDITIONS),
  reason: optionalNotes,
});

/** Reclasifica piezas (D-5.2) con un movimiento `reclassify`. Admin u operaciones de la principal. */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, INVENTORY_ROLES, {
    module: "inventoryGlobal",
    flag: null,
    deniedMessage: INVENTORY_DENIED,
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await reclassifyPieces(guard.context.db, {
      ...body.data,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/inventory/reclassify", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
