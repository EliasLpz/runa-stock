import { NextResponse } from "next/server";
import { z } from "zod";
import { RECEIVE_DEFAULT_OPTIONS } from "@/entities/inventory/model/schema";
import { isMainAdmin, loadWorkspaceActor } from "@/entities/member/server";
import { assertModuleOpen } from "@/entities/module-access/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  receiveCondition: z.enum(RECEIVE_DEFAULT_OPTIONS),
});

/**
 * Con qué entra lo que recibe la bodega (Fase 26, D-26.3): Nuevo o Bueno. Es de toda la bodega,
 * así que lo cambia el dueño o el admin de la principal, como la marca. Vive en
 * `settings.receiveCondition`; sólo propone el valor inicial al recibir, no cambia nada guardado.
 */
export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, receiveCondition } = body.data;

  const actor = await loadWorkspaceActor(db, workspaceId, auth.user);
  if (!actor) return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
  const blocked = assertModuleOpen(actor, "settings");
  if (blocked) return blocked;
  if (!isMainAdmin(actor)) {
    return NextResponse.json(
      { error: "Sólo el admin de la bodega principal cambia esto" },
      { status: 403 },
    );
  }
  if (actor.workspace.status !== "active" && !actor.isPlatformAdmin) {
    return NextResponse.json({ error: "La bodega no está activa" }, { status: 409 });
  }

  try {
    const ref = db.collection("workspaces").doc(workspaceId);
    const snapshot = await ref.get();
    const settings = (snapshot.data()?.settings ?? {}) as Record<string, unknown>;
    await ref.update({ settings: { ...settings, receiveCondition }, updatedAt: Date.now() });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.serverError("POST /api/workspace/receive-condition", error, { workspaceId });
    return NextResponse.json({ error: "No se pudo guardar" }, { status: 500 });
  }
}
