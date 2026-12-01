import { NextResponse, type NextRequest } from "next/server";
import {
  brandAssetPath,
  isPagePath,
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
 * Dominios propios por bodega (Fase 14, D-14.2). En el dominio de la plataforma no hace nada; en
 * `cdr.com` reescribe a las rutas de la bodega (`/` → `/cdr` con la tienda abierta o
 * `/cdr/acceso` si está cerrada o vive en su propia ruta; `/login` → `/cdr/acceso`). El manifiesto
 * y los íconos (`/manifest.webmanifest`, `/favicon.ico`, `/icon.png`, `/apple-icon.png`) van a
 * `/api/brand/{wid}/…` si la bodega personalizó su app (1.2.0). A los lectores de vista previa,
 * en el dominio propio y en `/{enlace}` de la plataforma, el HTML de `linkPreview` (1.2.1). No es
 * frontera de seguridad: eso son las reglas y las rutas `/api`.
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
    if (slug && db) return (await linkPreview(request, db, slug)) ?? NextResponse.next();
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
  const path = brandAssetPath(pathname, target.brandApp) ?? rewriteForDomain(pathname, target);
  if (!path) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = path;
  return NextResponse.rewrite(url);
}

export const config = {
  // Ni estáticos de Next ni la API: el ruteo importa para páginas y, desde la 1.2.0, para el
  // manifiesto y los íconos que enlaza el `<head>` (en un dominio propio son los de la bodega).
  matcher: ["/((?!_next/static|_next/image|api/|sw.js|icons/|assets/).*)"],
};
