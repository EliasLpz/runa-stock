import { NextResponse } from "next/server";
import { z } from "zod";
import { workspaceHasDomain } from "@/entities/domain/server";
import { isMainAdmin, loadActorName, loadWorkspaceActor } from "@/entities/member/server";
import { assertModuleOpen } from "@/entities/module-access/server";
import { brandInputSchema, saveWorkspaceBrand } from "@/entities/workspace/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = brandInputSchema.extend({ workspaceId: z.string().min(1) });

/**
 * Marca de la bodega (Fase 13): colores, esquema de la tienda, logo y cómo se llaman los puntos.
 * Dueño o admin de la bodega principal; `firestore.rules` no deja que un cliente escriba `theme`.
 */
export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const message = body.error.issues[0]?.message;
    return NextResponse.json({ error: message ?? "Petición inválida" }, { status: 400 });
  }
  const { workspaceId, theme, labels } = body.data;

  const actor = await loadWorkspaceActor(db, workspaceId, auth.user);
  if (!actor) return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
  const blocked = assertModuleOpen(actor, "settings");
  if (blocked) return blocked;
  if (!isMainAdmin(actor)) {
    return NextResponse.json(
      { error: "Sólo el admin de la bodega principal cambia la marca" },
      { status: 403 },
    );
  }
  if (actor.workspace.status !== "active" && !actor.isPlatformAdmin) {
    return NextResponse.json({ error: "La bodega no está activa" }, { status: 409 });
  }

  try {
    const result = await saveWorkspaceBrand(db, {
      workspaceId,
      brand: { theme, labels },
      actorName: await loadActorName(db, auth.user.uid),
      customDomain: await workspaceHasDomain(db, workspaceId, actor.workspace.username),
    });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.serverError("POST /api/workspace/theme", error, { workspaceId });
    return NextResponse.json({ error: "No se pudo guardar la marca" }, { status: 500 });
  }
}
