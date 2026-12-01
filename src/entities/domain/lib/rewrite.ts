/**
 * Ruteo por dominio propio (Fase 14, D-14.2), sin dependencias para probarlo solo.
 *
 * En `cdr.com` todo lo que no lleva ya la bodega se sirve como `/{slug}/…`: `/p/norte` es la
 * tienda del punto, `/pedido/…` el seguimiento y `/login` el login con la marca de la bodega
 * (`/{slug}/acceso`). Lo que ya empieza con `/{slug}` pasa tal cual: los enlaces internos del panel
 * siguen siendo `/{slug}/inicio` y funcionan igual en los dos dominios.
 *
 * La raíz (`/`) depende de la tienda principal: abierta y sin ruta propia, es la tienda; cerrada,
 * es el login. Con ruta propia (`storePath: "tienda"`), la tienda vive en `/tienda` y la raíz es
 * siempre el login, para que el equipo entre sin pasar por la tienda.
 */

/** Rutas globales que nunca se reescriben. */
const GLOBAL_PREFIXES = ["/_next", "/api", "/admin", "/legal", "/guia", "/reset-password"];

/** Archivos sueltos (`/favicon.ico`, `/manifest.webmanifest`, imágenes de `public/`). */
const FILE = /\/[^/]+\.[a-z0-9]{2,12}$/i;

export type DomainRoute = {
  slug: string;
  /** Tienda principal abierta (y las tiendas encendidas en la plataforma y en la bodega). */
  storeOpen: boolean;
  /** Ruta de la tienda en el dominio (`tienda`), o `null` para tenerla en la raíz. */
  storePath: string | null;
};

export function rewriteForDomain(pathname: string, route: DomainRoute): string | null {
  const { slug, storeOpen, storePath } = route;
  const path = pathname || "/";
  if (GLOBAL_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return null;
  }
  if (FILE.test(path)) return null;
  if (path === `/${slug}` || path.startsWith(`/${slug}/`)) return null;
  if (path === "/login" || path === "/login/") return `/${slug}/acceso`;
  if (storePath && (path === `/${storePath}` || path === `/${storePath}/`)) return `/${slug}`;
  if (path === "/") return storePath || !storeOpen ? `/${slug}/acceso` : `/${slug}`;
  return `/${slug}${path}`;
}

/**
 * Dominio de producción de Runa Stock. Va fijo además de `NEXT_PUBLIC_APP_URL` (hotfix 1.0.1): si
 * esa variable no llega al build, el host de la plataforma se buscaba en `domains` y, dado de alta
 * por error para una bodega, convertía `/login` en el login de esa bodega para todo el mundo.
 */
export const PLATFORM_HOSTNAMES: readonly string[] = ["stock.runaforge.app"];

/** Hosts de la plataforma: no se consultan en `domains` ni se pueden dar de alta como dominio. */
export function isPlatformHost(hostname: string, appUrl: string | undefined): boolean {
  if (["localhost", "127.0.0.1", "0.0.0.0", "[::1]"].includes(hostname)) return true;
  if (PLATFORM_HOSTNAMES.includes(hostname)) return true;
  if (/\.(hosted\.app|web\.app|firebaseapp\.com|run\.app)$/.test(hostname)) return true;
  if (!appUrl) return false;
  try {
    return new URL(appUrl).hostname === hostname;
  } catch {
    return false;
  }
}
