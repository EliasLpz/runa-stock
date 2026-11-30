import { NextResponse } from "next/server";
import { z } from "zod";
import { changeWorkspaceStatus, WORKSPACE_STATUS_ACTIONS } from "@/entities/workspace/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = z
  .object({
    action: z.enum(WORKSPACE_STATUS_ACTIONS),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((body) => body.action !== "suspend" || (body.reason?.length ?? 0) >= 3, {
    message: "Escribe el motivo de la suspensión",
    path: ["reason"],
  });

/**
 * Aprobar, suspender o reactivar una bodega (sólo super admin). Propaga el estado a sus miembros
 * en el mismo batch (D-1.4). Una transición fuera de lugar responde 409.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/admin/workspaces/[wid]/status">,
) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Petición inválida" },
      { status: 400 },
    );
  }

  const { wid } = await context.params;
  try {
    const result = await changeWorkspaceStatus(db, {
      workspaceId: wid,
      action: parsed.data.action,
      actorUid: auth.user.uid,
      reason: parsed.data.reason || null,
    });
    if (!result.ok && result.reason === "not-found") {
      return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
    }
    if (!result.ok) {
      return NextResponse.json(
        { error: `No se puede ${parsed.data.action} una bodega en estado ${result.current}` },
        { status: 409 },
      );
    }
    return NextResponse.json({ status: result.status, membersUpdated: result.membersUpdated });
  } catch (error) {
    logger.serverError("POST /api/admin/workspaces/[wid]/status", error, { wid });
    return NextResponse.json({ error: "No se pudo cambiar el estado" }, { status: 500 });
  }
}
