import { NextResponse } from "next/server";
import { z } from "zod";
import { receiveTransfer } from "@/entities/transfer/server";
import { guardInventory, inventoryErrorResponse } from "../../../inventory/_lib/guard";
import { canHandleTransfer } from "../../_lib/access";

const bodySchema = z.object({ workspaceId: z.string().min(1) });

/** El punto destino recibe la asignación (admin u operaciones del punto, o admin de la principal). */
export async function POST(
  request: Request,
  context: RouteContext<"/api/transfers/[transferId]/receive">,
) {
  const { transferId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, [], {
    flag: "enableAssignments",
    deniedMessage: "Sólo admin u operaciones del punto reciben esta asignación",
    authorize: canHandleTransfer(body.data.workspaceId, transferId, ["admin"]),
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await receiveTransfer(guard.context.db, {
      workspaceId: body.data.workspaceId,
      transferId,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/transfers/[id]/receive", error, {
      workspaceId: body.data.workspaceId,
      transferId,
    });
  }
}
