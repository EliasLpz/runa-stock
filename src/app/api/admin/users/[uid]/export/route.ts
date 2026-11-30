import { NextResponse } from "next/server";
import { exportAccount } from "@/features/workspace-export/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

/**
 * Exportación de una cuenta en JSON (sólo super admin): se descarga sola antes de eliminarla. Mismo
 * criterio que la de la bodega: en español, sin ids ni rutas.
 */
export async function GET(
  request: Request,
  context: RouteContext<"/api/admin/users/[uid]/export">,
) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  const { uid } = await context.params;
  try {
    const data = await exportAccount(db, uid);
    if (!data) return NextResponse.json({ error: "La cuenta no existe" }, { status: 404 });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logger.serverError("GET /api/admin/users/[uid]/export", error, { uid });
    return NextResponse.json({ error: "No se pudo armar la exportación" }, { status: 500 });
  }
}
