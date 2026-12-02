import { NextResponse } from "next/server";
import { z } from "zod";
import {
  BLOCKABLE_MODULES,
  MAX_BLOCK_NOTE_LENGTH,
  parseBlockedModules,
} from "@/entities/module-access/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = z.object({
  blockedModules: z.array(z.string()).max(BLOCKABLE_MODULES.length * 2),
  note: z.string().trim().max(MAX_BLOCK_NOTE_LENGTH).nullable().optional(),
});

/**
 * Fase 19 · Apaga módulos a una cuenta en todas sus bodegas (D-19.1). Sólo super admin; el cliente
 * no puede escribir `blockedModules` (`firestore.rules` sólo le deja `displayName` y lo legal).
 *
 * Sí se puede sobre uno mismo y sobre otro super admin, a propósito: es justo el caso de la cuenta
 * de Elias que sólo administra. "Super admin" no es un módulo, así que nunca se queda fuera de
 * esta pantalla para volver a abrirlos.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/admin/users/[uid]/modules">,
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
  const blockedModules = parseBlockedModules(parsed.data.blockedModules);
  if (blockedModules.length !== new Set(parsed.data.blockedModules).size) {
    return NextResponse.json({ error: "Hay módulos que no existen" }, { status: 400 });
  }
  const note = blockedModules.length > 0 ? parsed.data.note?.trim() || null : null;

  const { uid } = await context.params;
  try {
    const userRef = db.collection("users").doc(uid);
    const snapshot = await userRef.get();
    if (!snapshot.exists) {
      return NextResponse.json({ error: "La cuenta no existe" }, { status: 404 });
    }
    await userRef.update({
      blockedModules,
      blockedModulesNote: note,
      blockedModulesUpdatedAt: Date.now(),
      blockedModulesUpdatedBy: auth.user.uid,
    });
    return NextResponse.json({ blockedModules, note });
  } catch (error) {
    logger.serverError("POST /api/admin/users/[uid]/modules", error, { uid });
    return NextResponse.json({ error: "No se pudieron guardar los módulos" }, { status: 500 });
  }
}
