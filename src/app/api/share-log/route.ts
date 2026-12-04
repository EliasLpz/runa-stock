import { NextResponse } from "next/server";
import { z } from "zod";
import { MESSAGE_KINDS } from "@/entities/messaging/model/templates";
import { appendShareLog, SHARE_LOG_TARGETS } from "@/entities/shared-doc/server";
import { guardInventory, inventoryErrorResponse } from "../inventory/_lib/guard";
import { canShareAt, SHARE_GUARD } from "../shared-docs/_lib/access";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  kind: z.enum(SHARE_LOG_TARGETS),
  docId: z.string().min(1).max(120),
  messageKind: z.enum(MESSAGE_KINDS),
});

/**
 * Anota que se abrió WhatsApp con un mensaje para el cliente (Fase 20, D-20.6). Quien vende en la
 * ubicación del documento; el cliente nunca se entera de este registro.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, kind, docId, messageKind } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    ...SHARE_GUARD[kind],
    deniedMessage: "Sólo admin o ventas de esa ubicación anotan envíos",
    authorize: canShareAt(workspaceId, kind, docId, ["admin", "ventas"]),
  });
  if (!guard.ok) return guard.response;
  try {
    const entry = await appendShareLog(guard.context.db, {
      workspaceId,
      kind,
      docId,
      messageKind,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(entry);
  } catch (error) {
    return inventoryErrorResponse("POST /api/share-log", error, { workspaceId, kind, docId });
  }
}
