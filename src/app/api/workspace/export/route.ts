import { NextResponse } from "next/server";
import { isMainAdmin, loadWorkspaceActor } from "@/entities/member/server";
import { exportWorkspace } from "@/features/workspace-export/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

/**
 * Toda la bodega en JSON (Ajustes 9): la descarga el dueño o el admin de la bodega principal, y el
 * super admin para entregársela a un cliente. Funciona aunque la bodega esté suspendida: es
 * justo cuando un cliente que se va pide su información.
 */
export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (!workspaceId) return NextResponse.json({ error: "Falta la bodega" }, { status: 400 });

  const actor = await loadWorkspaceActor(db, workspaceId, auth.user);
  if (!actor) return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
  if (!isMainAdmin(actor)) {
    return NextResponse.json(
      { error: "Sólo el admin de la bodega principal exporta la bodega" },
      { status: 403 },
    );
  }

  try {
    return NextResponse.json(await exportWorkspace(db, workspaceId), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    logger.serverError("workspace/export", error, { workspaceId });
    return NextResponse.json({ error: "No se pudo armar la exportación" }, { status: 500 });
  }
}
