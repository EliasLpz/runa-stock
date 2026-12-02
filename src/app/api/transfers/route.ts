import { NextResponse } from "next/server";
import { z } from "zod";
import { notifyTransferSent } from "@/entities/push/server";
import { saveTransfer, transferInputSchema } from "@/entities/transfer/server";
import { guardInventory, inventoryErrorResponse } from "../inventory/_lib/guard";
import { ASSIGN_DENIED, ASSIGN_ROLES } from "./_lib/access";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  /** Sin id se crea; con id se edita el borrador. */
  transferId: z.string().min(1).max(128).nullable().default(null),
  transfer: transferInputSchema,
  send: z.boolean().default(false),
});

/** Crea o edita una asignación y, con `send`, la envía al punto (D-6.1 a D-6.3). */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, ASSIGN_ROLES, {
    module: "assignments",
    flag: "enableAssignments",
    deniedMessage: ASSIGN_DENIED,
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await saveTransfer(guard.context.db, {
      ...body.data,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    // Aviso push al punto (Ajustes 3): falla en silencio y no cambia la respuesta.
    if (body.data.send) {
      await notifyTransferSent(
        guard.context.db,
        body.data.workspaceId,
        result.transferId,
        guard.context.uid,
      );
    }
    return NextResponse.json(result, { status: body.data.transferId ? 200 : 201 });
  } catch (error) {
    return inventoryErrorResponse("POST /api/transfers", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
