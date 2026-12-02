import { NextResponse } from "next/server";
import { z } from "zod";
import { cancelTransfer } from "@/entities/transfer/server";
import { guardInventory, inventoryErrorResponse } from "../../../inventory/_lib/guard";
import { ASSIGN_DENIED, ASSIGN_ROLES } from "../../_lib/access";

const bodySchema = z.object({ workspaceId: z.string().min(1) });

/** Cancela un borrador de asignación. Admin o ventas de la principal. */
export async function POST(
  request: Request,
  context: RouteContext<"/api/transfers/[transferId]/cancel">,
) {
  const { transferId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, ASSIGN_ROLES, {
    module: "assignments",
    flag: "enableAssignments",
    deniedMessage: ASSIGN_DENIED,
  });
  if (!guard.ok) return guard.response;
  try {
    await cancelTransfer(guard.context.db, { workspaceId: body.data.workspaceId, transferId });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return inventoryErrorResponse("POST /api/transfers/[id]/cancel", error, {
      workspaceId: body.data.workspaceId,
      transferId,
    });
  }
}
