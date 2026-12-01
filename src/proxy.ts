import { NextResponse, type NextRequest } from "next/server";
import {
  brandAssetPath,
  isPlatformHost,
  normalizeHostname,
  resolveDomainTarget,
  rewriteForDomain,
} from "@/entities/domain/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";

/**
 * Dominios propios por bodega (Fase 14, D-14.2). En el dominio de la plataforma no hace nada; en
 * `cdr.com` reescribe a las rutas de la bodega (`/` → `/cdr` con la tienda abierta o
 * `/cdr/acceso` si está cerrada o vive en su propia ruta; `/login` → `/cdr/acceso`). El manifiesto
 * y los íconos (`/manifest.webmanifest`, `/favicon.ico`, `/icon.png`, `/apple-icon.png`) van a
 * `/api/brand/{wid}/…` si la bodega personalizó su app (1.2.0). No es frontera de seguridad: eso
 * son las reglas y las rutas `/api`.
 */
export async function proxy(request: NextRequest) {
  // Detrás del balanceador de App Hosting el host original puede venir en `x-forwarded-host`.
  const raw = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  const hostname = normalizeHostname(raw.split(",")[0] ?? "");
  if (!hostname || isPlatformHost(hostname, process.env.NEXT_PUBLIC_APP_URL)) {
    return NextResponse.next();
  }
  const db = getAdminFirestore();
  if (!db) return NextResponse.next();
  const target = await resolveDomainTarget(db, hostname);
  if (!target) return NextResponse.next();
  const path =
    brandAssetPath(request.nextUrl.pathname, target.brandApp) ??
    rewriteForDomain(request.nextUrl.pathname, target);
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
