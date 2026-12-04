import { NextResponse } from "next/server";
import { workspaceUsage } from "@/features/admin/server";
import { getAdminFirestore, getAdminStorageBucket } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

/** Cuántas bodegas se revisan a la vez (cada una son unas pocas consultas y un listado). */
const CONCURRENCY = 5;

/**
 * Actividad y uso estimado de cada bodega (sólo super admin, 4-dic-2026): para ver cuáles se usan,
 * cuánto llevan inactivas y cuál pesa más. Sólo lee; no se guarda nada.
 */
export async function GET(request: Request) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  try {
    const bucket = getAdminStorageBucket();
    const ids = (await db.collection("workspaces").get()).docs.map((document) => document.id);
    const now = Date.now();
    const workspaces = [];
    for (let start = 0; start < ids.length; start += CONCURRENCY) {
      workspaces.push(
        ...(await Promise.all(
          ids.slice(start, start + CONCURRENCY).map((id) => workspaceUsage(db, bucket, id, now)),
        )),
      );
    }
    return NextResponse.json({ workspaces }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logger.serverError("GET /api/admin/workspace-usage", error);
    return NextResponse.json({ error: "No se pudo calcular el uso" }, { status: 500 });
  }
}
