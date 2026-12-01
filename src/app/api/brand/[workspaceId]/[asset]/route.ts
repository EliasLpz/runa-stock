import { NextResponse } from "next/server";
import {
  brandManifest,
  hasCustomApp,
  isOwnBrandingUrl,
  parseTheme,
  type BrandAsset,
} from "@/entities/workspace/server";
import type { AppIconKey } from "@/entities/workspace";
import { getAdminFirestore, getAdminStorageBucket } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { storageObjectPath } from "@/shared/lib/storage-object-path";

const ICONS: Record<Exclude<BrandAsset, "manifest">, AppIconKey> = {
  "icon-192": "icon192",
  "icon-512": "icon512",
  "maskable-512": "maskable512",
  apple: "apple180",
  favicon: "favicon48",
};

function notFound() {
  return NextResponse.json({ error: "No encontrado" }, { status: 404 });
}

/**
 * La app instalable de una bodega en su dominio propio (1.2.0): manifiesto e íconos, servidos desde
 * el mismo origen (sin tocar la CSP y sin el token de Storage en el manifiesto). `src/proxy.ts`
 * reescribe aquí `/manifest.webmanifest`, `/favicon.ico`, `/icon.png` y `/apple-icon.png` del
 * dominio. Público como la tienda: sólo sirve la marca que la bodega activa tiene puesta, nunca un
 * archivo cualquiera de Storage.
 *
 * `Cache-Control: private`: la misma URL del dominio (`/favicon.ico`) responde distinto según el
 * host, así que no se deja en cachés compartidas; el navegador sí la guarda un rato.
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/api/brand/[workspaceId]/[asset]">,
) {
  const { workspaceId, asset } = await context.params;
  if (asset !== "manifest" && !(asset in ICONS)) return notFound();
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });

  try {
    const workspace = (await db.collection("workspaces").doc(workspaceId).get()).data();
    if (!workspace || workspace.status !== "active") return notFound();
    const theme = parseTheme(workspace.theme);

    if (asset === "manifest") {
      if (!hasCustomApp(theme)) return notFound();
      const name =
        typeof workspace.name === "string" && workspace.name.trim()
          ? workspace.name.trim()
          : String(workspace.username ?? "Tienda");
      const version = typeof workspace.themeUpdatedAt === "number" ? workspace.themeUpdatedAt : 0;
      return new Response(JSON.stringify(brandManifest({ workspaceId, name, theme, version })), {
        headers: {
          "Content-Type": "application/manifest+json; charset=utf-8",
          "Cache-Control": "private, max-age=300",
        },
      });
    }

    const url = theme.appIcon?.[ICONS[asset as keyof typeof ICONS]];
    const path = url && isOwnBrandingUrl(workspaceId, url) ? storageObjectPath(url) : null;
    if (!path || !path.startsWith(`workspaces/${workspaceId}/branding/`)) return notFound();
    const bucket = getAdminStorageBucket();
    if (!bucket) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
    const [bytes] = await bucket.file(path).download();
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    logger.serverError("GET /api/brand", error, { workspaceId, asset });
    return NextResponse.json({ error: "No se pudo leer la marca" }, { status: 500 });
  }
}
