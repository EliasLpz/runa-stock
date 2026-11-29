/**
 * Ruteo por dominio propio (Fase 14, D-14.2), sin dependencias para probarlo solo.
 *
 * En `cdr.com` todo lo que no lleva ya la bodega se sirve como `/{slug}/…`: `/` es la tienda,
 * `/p/papas` la del punto, `/pedido/…` el seguimiento y `/login` el login con la marca de la
 * bodega (`/{slug}/acceso`). Lo que ya empieza con `/{slug}` pasa tal cual: los enlaces internos
 * del panel siguen siendo `/{slug}/inicio` y funcionan igual en los dos dominios.
 */

/** Rutas globales que nunca se reescriben. */
const GLOBAL_PREFIXES = ["/_next", "/api", "/admin", "/legal", "/guia", "/reset-password"];

/** Archivos sueltos (`/favicon.ico`, `/manifest.webmanifest`, imágenes de `public/`). */
const FILE = /\/[^/]+\.[a-z0-9]{2,12}$/i;

export function rewriteForDomain(pathname: string, slug: string): string | null {
  const path = pathname || "/";
  if (GLOBAL_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return null;
  }
  if (FILE.test(path)) return null;
  if (path === `/${slug}` || path.startsWith(`/${slug}/`)) return null;
  if (path === "/login" || path === "/login/") return `/${slug}/acceso`;
  return path === "/" ? `/${slug}` : `/${slug}${path}`;
}

/** Hosts de la plataforma: no se consultan en `domains`. */
export function isPlatformHost(hostname: string, appUrl: string | undefined): boolean {
  if (["localhost", "127.0.0.1", "0.0.0.0", "[::1]"].includes(hostname)) return true;
  if (/\.(hosted\.app|web\.app|firebaseapp\.com|run\.app)$/.test(hostname)) return true;
  if (!appUrl) return false;
  try {
    return new URL(appUrl).hostname === hostname;
  } catch {
    return false;
  }
}
