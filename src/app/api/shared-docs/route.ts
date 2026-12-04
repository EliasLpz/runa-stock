import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureShareToken, SHARED_DOC_KINDS } from "@/entities/shared-doc/server";
import { guardInventory, inventoryErrorResponse } from "../inventory/_lib/guard";
import { canShareAt, SHARE_GUARD } from "./_lib/access";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  kind: z.enum(SHARED_DOC_KINDS),
  docId: z.string().min(1).max(120),
});

/**
 * Enlace público a una nota o cotización (Fase 20, D-20.2): devuelve el vigente o crea uno. Lo
 * pide quien vende en la ubicación del documento.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, kind, docId } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    ...SHARE_GUARD[kind],
    deniedMessage: "Sólo admin o ventas de esa ubicación mandan este documento",
    authorize: canShareAt(workspaceId, kind, docId, ["admin", "ventas"]),
  });
  if (!guard.ok) return guard.response;
  try {
    const { token } = await ensureShareToken(guard.context.db, { workspaceId, kind, docId });
    return NextResponse.json({ token });
  } catch (error) {
    return inventoryErrorResponse("POST /api/shared-docs", error, { workspaceId, kind, docId });
  }
}
