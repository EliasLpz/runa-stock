import { NextResponse } from "next/server";
import { z } from "zod";
import { returnTransfer } from "@/entities/transfer/server";
import { guardInventory, inventoryErrorResponse } from "../../../inventory/_lib/guard";
import { optionalNotes } from "../../../inventory/_lib/schemas";
import { canHandleTransfer } from "../../_lib/access";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  lines: z
    .array(
      z.object({
        lineId: z.string().min(1).max(64),
        qty: z.number().int().min(0).max(10_000).default(0),
        unitIds: z.array(z.string().min(1).max(128)).max(100).default([]),
      }),
    )
    .min(1)
    .max(100),
  reason: optionalNotes,
});

/** Devolución punto → bodega, total o parcial (y rechazo de lo que sigue en camino). */
export async function POST(
  request: Request,
  context: RouteContext<"/api/transfers/[transferId]/return">,
) {
  const { transferId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, [], {
    module: "locationInventory",
    flag: "enableAssignments",
    deniedMessage: "No puedes devolver esta asignación",
    authorize: canHandleTransfer(body.data.workspaceId, transferId),
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await returnTransfer(guard.context.db, {
      ...body.data,
      transferId,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/transfers/[id]/return", error, {
      workspaceId: body.data.workspaceId,
      transferId,
    });
  }
}
