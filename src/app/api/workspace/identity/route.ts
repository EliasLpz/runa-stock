import { NextResponse } from "next/server";
import { z } from "zod";
import { validateUsername } from "@/entities/username/server";
import { identityInputSchema, renameWorkspaceIdentity } from "@/entities/workspace/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = identityInputSchema.extend({ workspaceId: z.string().min(1) });

/**
 * El dueño cambia el nombre y el enlace de su bodega (Ajustes 5): una sola vez. Sólo el dueño:
 * es la identidad de toda la bodega, y el enlace viejo queda como alias suyo.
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
  const workspace = (await db.collection("workspaces").doc(body.data.workspaceId).get()).data();
  if (!workspace) return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
  if (workspace.ownerId !== auth.user.uid) {
    return NextResponse.json(
      { error: "Sólo el dueño cambia el nombre y el enlace" },
      { status: 403 },
    );
  }
  if (workspace.status !== "active") {
    return NextResponse.json({ error: "La bodega no está activa" }, { status: 409 });
  }
  const slug = validateUsername(body.data.username);
  if (!slug.ok) return NextResponse.json({ error: slug.message }, { status: 400 });

  try {
    const result = await renameWorkspaceIdentity(db, {
      workspaceId: body.data.workspaceId,
      name: body.data.name,
      username: slug.username,
      consumesQuota: true,
    });
    return result.ok
      ? NextResponse.json({ name: result.name, username: result.username })
      : NextResponse.json({ error: result.error }, { status: result.status });
  } catch (error) {
    logger.serverError("POST /api/workspace/identity", error, {
      workspaceId: body.data.workspaceId,
    });
    return NextResponse.json({ error: "No se pudo cambiar el nombre" }, { status: 500 });
  }
}
