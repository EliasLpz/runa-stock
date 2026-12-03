import { NextResponse } from "next/server";
import { unsubscribeByToken } from "@/entities/campaign/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * Baja con un clic (Fase 25, D-25.7): la llama Gmail o Yahoo con `List-Unsubscribe-Post` y la
 * página `/baja/{token}` con su botón. Pública: la ficha es el permiso.
 */
export async function POST(_request: Request, context: RouteContext<"/api/unsubscribe/[token]">) {
  const { token } = await context.params;
  if (!TOKEN.test(token)) return NextResponse.json({ error: "Enlace inválido" }, { status: 404 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  try {
    const done = await unsubscribeByToken(db, token);
    if (!done) return NextResponse.json({ error: "Enlace inválido" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.serverError("POST /api/unsubscribe/[token]", error);
    return NextResponse.json({ error: "No se pudo dar de baja" }, { status: 500 });
  }
}
