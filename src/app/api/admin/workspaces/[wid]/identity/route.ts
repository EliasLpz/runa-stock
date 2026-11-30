import { NextResponse } from "next/server";
import { z } from "zod";
import { validateUsername } from "@/entities/username/server";
import {
  identityInputSchema,
  renameWorkspaceIdentity,
  resetIdentityChanges,
} from "@/entities/workspace/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = z.union([z.object({ resetChangeCount: z.literal(true) }), identityInputSchema]);

/**
 * Soporte del super admin (Ajustes 5): renombra una bodega sin gastarle su cambio, o se lo repone
 * para que el dueño vuelva a elegir desde su pantalla.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/admin/workspaces/[wid]/identity">,
) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const message = body.error.issues[0]?.message;
    return NextResponse.json({ error: message ?? "Petición inválida" }, { status: 400 });
  }
  const { wid } = await context.params;
  try {
    if ("resetChangeCount" in body.data) {
      const found = await resetIdentityChanges(db, wid);
      return found
        ? NextResponse.json({ identityChangeCount: 0 })
        : NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
    }
    const slug = validateUsername(body.data.username);
    if (!slug.ok) return NextResponse.json({ error: slug.message }, { status: 400 });
    const result = await renameWorkspaceIdentity(db, {
      workspaceId: wid,
      name: body.data.name,
      username: slug.username,
      consumesQuota: false,
    });
    return result.ok
      ? NextResponse.json({ name: result.name, username: result.username })
      : NextResponse.json({ error: result.error }, { status: result.status });
  } catch (error) {
    logger.serverError("POST /api/admin/workspaces/[wid]/identity", error, { wid });
    return NextResponse.json({ error: "No se pudo cambiar la identidad" }, { status: 500 });
  }
}
