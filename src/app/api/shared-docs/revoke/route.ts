import { NextResponse } from "next/server";
import { z } from "zod";
import { revokeShareToken, SHARED_DOC_KINDS } from "@/entities/shared-doc/server";
import { guardInventory, inventoryErrorResponse } from "../../inventory/_lib/guard";
import { canShareAt, SHARE_GUARD } from "../_lib/access";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  kind: z.enum(SHARED_DOC_KINDS),
  docId: z.string().min(1).max(120),
});

/** Revoca el enlace público (D-20.2): sólo el admin de la ubicación del documento. */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, kind, docId } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    ...SHARE_GUARD[kind],
    deniedMessage: "Sólo el admin de esa ubicación revoca el enlace",
    authorize: canShareAt(workspaceId, kind, docId, ["admin"]),
  });
  if (!guard.ok) return guard.response;
  try {
    return NextResponse.json(
      await revokeShareToken(guard.context.db, {
        workspaceId,
        kind,
        docId,
        actorName: guard.context.actorName,
      }),
    );
  } catch (error) {
    return inventoryErrorResponse("POST /api/shared-docs/revoke", error, {
      workspaceId,
      kind,
      docId,
    });
  }
}
