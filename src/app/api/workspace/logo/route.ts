import { NextResponse } from "next/server";
import { loadWorkspaceActor } from "@/entities/member/server";
import { isOwnBrandingUrl, parseTheme } from "@/entities/workspace/server";
import { getAdminFirestore, getAdminStorageBucket } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

/** Ruta del objeto dentro del bucket a partir de su URL de descarga (`/v0/b/{bucket}/o/{ruta}`). */
function objectPath(url: string): string | null {
  const pathname = new URL(url).pathname;
  const marker = "/o/";
  const index = pathname.indexOf(marker);
  return index === -1 ? null : decodeURIComponent(pathname.slice(index + marker.length));
}

/**
 * El logo de la bodega, servido desde el mismo origen para los PDF (Ajustes 4). Leerlo directo de
 * Storage desde el navegador exige configurar CORS en el bucket; por aquí no hace falta. Sólo
 * gente de la bodega, y sólo el logo que tiene puesto (no es un proxy a cualquier archivo).
 */
export async function GET(request: Request) {
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (!workspaceId) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  const bucket = getAdminStorageBucket();
  if (!db || !bucket) {
    return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  }

  const actor = await loadWorkspaceActor(db, workspaceId, auth.user);
  if (!actor) return NextResponse.json({ error: "La bodega no existe" }, { status: 404 });
  const hasAccess =
    actor.isOwner ||
    actor.isPlatformAdmin ||
    Object.keys(actor.access).some((location) => !actor.suspendedLocations.includes(location));
  if (!hasAccess) return NextResponse.json({ error: "Sin acceso" }, { status: 403 });

  try {
    const snapshot = await db.collection("workspaces").doc(workspaceId).get();
    const logoUrl = parseTheme(snapshot.data()?.theme).logoUrl;
    const path = logoUrl && isOwnBrandingUrl(workspaceId, logoUrl) ? objectPath(logoUrl) : null;
    if (!path || !path.startsWith(`workspaces/${workspaceId}/branding/`)) {
      return NextResponse.json({ error: "Sin logo" }, { status: 404 });
    }
    const file = bucket.file(path);
    const [[bytes], [metadata]] = await Promise.all([file.download(), file.getMetadata()]);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": metadata.contentType ?? "application/octet-stream",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (error) {
    logger.serverError("GET /api/workspace/logo", error, { workspaceId });
    return NextResponse.json({ error: "No se pudo leer el logo" }, { status: 500 });
  }
}
