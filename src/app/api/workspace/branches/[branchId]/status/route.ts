import { NextResponse } from "next/server";
import { z } from "zod";
import { BRANCH_STATUS_ACTIONS, changeBranchStatus } from "@/entities/branch/server";
import { isMainAdmin, loadWorkspaceActor } from "@/entities/member/server";
import { assertModuleOpen } from "@/entities/module-access/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  action: z.enum(BRANCH_STATUS_ACTIONS),
});

/** Suspender, archivar o reactivar un punto: dueño, admin de la bodega principal o super admin. */
export async function POST(
  request: Request,
  context: RouteContext<"/api/workspace/branches/[branchId]/status">,
) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, action } = body.data;
  const { branchId } = await context.params;

  const actor = await loadWorkspaceActor(db, workspaceId, auth.user);
  if (!actor) return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
  const blocked = assertModuleOpen(actor, "branches");
  if (blocked) return blocked;
  if (!isMainAdmin(actor)) {
    return NextResponse.json(
      { error: "Sólo el admin de la bodega maneja los puntos" },
      { status: 403 },
    );
  }
  if (actor.workspace.status !== "active" && !actor.isPlatformAdmin) {
    return NextResponse.json({ error: "La bodega no está activa" }, { status: 409 });
  }

  try {
    const result = await changeBranchStatus(db, { workspaceId, branchId, action });
    if (!result.ok && result.reason === "not-found") {
      return NextResponse.json({ error: "El punto no existe" }, { status: 404 });
    }
    if (!result.ok) {
      return NextResponse.json(
        { error: `No se puede ${action} un punto ${result.current}` },
        { status: 409 },
      );
    }
    return NextResponse.json({ status: result.status, membersUpdated: result.membersUpdated });
  } catch (error) {
    logger.serverError("POST /api/workspace/branches/[branchId]/status", error, {
      workspaceId,
      branchId,
    });
    return NextResponse.json({ error: "No se pudo cambiar el estado del punto" }, { status: 500 });
  }
}
