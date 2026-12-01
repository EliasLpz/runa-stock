import { NextResponse, type NextRequest } from "next/server";
import {
  brandAssetPath,
  HEAD_METADATA_MARKER,
  isPagePath,
  isPublicSlugPage,
  isPlatformHost,
  normalizeHostname,
  platformSlugFromPath,
  resolveDomainTarget,
  rewriteForDomain,
} from "@/entities/domain/server";
import { isPreviewBot, linkPreviewHtml, loadBrandMeta } from "@/entities/workspace/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";

type Db = NonNullable<ReturnType<typeof getAdminFirestore>>;

/**
 * Vista previa de enlaces (1.2.1): a WhatsApp, Facebook, Telegram… se les responde un HTML corto
 * con la marca de la bodega en el `<head>` (`linkPreviewHtml`). En App Hosting la página llega
 * como cascarón prerenderizado con los metadatos en streaming dentro del `<body>`, y WhatsApp sólo
 * lee el `<head>`. Nunca en cachés compartidas: la misma URL responde distinto a una persona.
 */
async function linkPreview(request: NextRequest, db: Db, slug: string) {
  const meta = await loadBrandMeta(db, slug);
  if (!meta) return null;
  const host = request.headers.get("x-forwarded-host")?.split(",")[0] ?? request.nextUrl.host;
  const url = `https://${host}${request.nextUrl.pathname}`;
  return new NextResponse(linkPreviewHtml(meta, url), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      Vary: "User-Agent",
    },
  });
}

/**
 * Encabezados de la petición con la marca de "metadatos en el `<head>`" en el `User-Agent` (1.2.2,
 * ver `HEAD_METADATA_MARKER`). Así WhatsApp Web, la app de escritorio y cualquier lector que se
 * presente como navegador ven el título y el Open Graph de la bodega en el `<head>`.
 */
function headMetadataInit(request: NextRequest) {
  const headers = new Headers(request.headers);
  const agent = headers.get("user-agent") ?? "";
  headers.set("user-agent", `${agent} ${HEAD_METADATA_MARKER}`.trim());
  // Diagnóstico (1.2.2): el agente con el que la petición le llegó a la app. En App Hosting el de
  // WhatsApp se registra en el balanceador pero no se veía aquí; con esto se comprueba con curl.
  return {
    request: { headers },
    headers: { "x-runa-agent": agent.slice(0, 120) || "(vacío)" },
  };
}

/**
 * Dominios propios por bodega (Fase 14, D-14.2). En el dominio de la plataforma no hace nada; en
 * `cdr.com` reescribe a las rutas de la bodega (`/` → `/cdr` con la tienda abierta o
 * `/cdr/acceso` si está cerrada o vive en su propia ruta; `/login` → `/cdr/acceso`). El manifiesto
 * y los íconos (`/manifest.webmanifest`, `/favicon.ico`, `/icon.png`, `/apple-icon.png`) van a
 * `/api/brand/{wid}/…` si la bodega personalizó su app (1.2.0). A los lectores de vista previa,
 * en el dominio propio y en `/{enlace}` de la plataforma, el HTML de `linkPreview` (1.2.1). En
 * las páginas de la bodega, la marca de metadatos en el `<head>` (1.2.2). No es frontera de
 * seguridad: eso son las reglas y las rutas `/api`.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const previewBot =
    (request.method === "GET" || request.method === "HEAD") &&
    isPreviewBot(request.headers.get("user-agent")) &&
    isPagePath(pathname);
  // Detrás del balanceador de App Hosting el host original puede venir en `x-forwarded-host`.
  const raw = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  const hostname = normalizeHostname(raw.split(",")[0] ?? "");
  if (!hostname || isPlatformHost(hostname, process.env.NEXT_PUBLIC_APP_URL)) {
    const slug = previewBot ? platformSlugFromPath(pathname) : null;
    const db = slug ? getAdminFirestore() : null;
    if (slug && db) {
      const preview = await linkPreview(request, db, slug);
      if (preview) return preview;
    }
    if (isPublicSlugPage(pathname)) {
      return NextResponse.next(headMetadataInit(request));
    }
    return NextResponse.next();
  }
  const db = getAdminFirestore();
  if (!db) return NextResponse.next();
  const target = await resolveDomainTarget(db, hostname);
  if (!target) return NextResponse.next();
  if (previewBot) {
    const preview = await linkPreview(request, db, target.slug);
    if (preview) return preview;
  }
  const asset = brandAssetPath(pathname, target.brandApp);
  const path = asset ?? rewriteForDomain(pathname, target);
  const page = !asset && isPagePath(pathname);
  const init = page ? headMetadataInit(request) : undefined;
  if (!path) return NextResponse.next(init);
  const url = request.nextUrl.clone();
  url.pathname = path;
  return NextResponse.rewrite(url, init);
}

export const config = {
  // Ni estáticos de Next ni la API: el ruteo importa para páginas y, desde la 1.2.0, para el
  // manifiesto y los íconos que enlaza el `<head>` (en un dominio propio son los de la bodega).
  matcher: ["/((?!_next/static|_next/image|api/|sw.js|icons/|assets/).*)"],
};
