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
const GLOBAL_PREFIXES = [
  "/_next",
  "/api",
  "/admin",
  "/legal",
  "/guia",
  "/reset-password",
  // Fase 25: página de baja de las campañas.
  "/baja",
];

/** Archivos sueltos (`/favicon.ico`, `/manifest.webmanifest`, imágenes de `public/`). */
const FILE = /\/[^/]+\.[a-z0-9]{2,12}$/i;

/** El catálogo para Meta y Google (Fase 23): de la tienda principal o de un punto. */
const CATALOG_FEED = /^\/(p\/[^/]+\/)?catalogo\.xml$/;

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
  if (CATALOG_FEED.test(path)) return `/${slug}${path}`;
  if (FILE.test(path)) return null;
  if (path === `/${slug}` || path.startsWith(`/${slug}/`)) return null;
  if (path === "/login" || path === "/login/") return `/${slug}/acceso`;
  if (storePath && (path === `/${storePath}` || path === `/${storePath}/`)) return `/${slug}`;
  if (path === "/") return storePath || !storeOpen ? `/${slug}/acceso` : `/${slug}`;
  return `/${slug}${path}`;
}

/** ¿Es una página (no un archivo ni una ruta global)? Para la vista previa de enlaces (1.2.1). */
export function isPagePath(pathname: string): boolean {
  const path = pathname || "/";
  if (FILE.test(path)) return false;
  return !GLOBAL_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/** Rutas de la plataforma que no son el enlace de una bodega. */
const PLATFORM_PAGES = new Set([
  "login",
  "guia",
  "legal",
  "admin",
  "reset-password",
  "api",
  "_next",
  "baja",
]);

/**
 * El enlace de bodega al que apunta una ruta de la plataforma (`/cdr`, `/cdr/p/norte` → `cdr`), o
 * `null` (la landing, `/login`, la guía, archivos). Sólo un candidato: quien llama confirma que
 * existe.
 */
export function platformSlugFromPath(pathname: string): string | null {
  if (!isPagePath(pathname)) return null;
  const first = pathname.split("/")[1] ?? "";
  if (!first || PLATFORM_PAGES.has(first)) return null;
  try {
    return decodeURIComponent(first);
  } catch {
    return null;
  }
}

/**
 * Páginas públicas de una bodega bajo `/{enlace}`: tienda, su login, tiendas de punto, pedidos y
 * documentos compartidos (Fase 20).
 */
const PUBLIC_SLUG_PAGE = /^\/[^/]+(\/(acceso|p\/[^/]+|pedido\/[^/]+|doc\/[^/]+))?\/?$/;

/** ¿Es una página pública de bodega en la plataforma (`/cdr`, `/cdr/acceso`, `/cdr/p/norte`)? */
export function isPublicSlugPage(pathname: string): boolean {
  return platformSlugFromPath(pathname) !== null && PUBLIC_SLUG_PAGE.test(pathname);
}

/**
 * Marca que `src/proxy.ts` agrega al `User-Agent` de las páginas públicas de una bodega (1.2.2) y
 * que `htmlLimitedBots` (`next.config.ts`) reconoce: Next las renderiza completas con los metadatos
 * en el `<head>`, sin el cascarón prerenderizado que los mandaba al `<body>`. No depende del agente
 * real, que en App Hosting no siempre le llega a la app.
 */
export const HEAD_METADATA_MARKER = "RunaStockHeadMetadata";

/** Qué personalizó la bodega de su app instalable (1.2.0). */
export type DomainBrandApp = {
  workspaceId: string;
  /** Subió su ícono: favicon, ícono de Apple y el de `<link rel="icon">` son los suyos. */
  icons: boolean;
  /** Ícono o nombre propio: el manifiesto es el suyo. */
  manifest: boolean;
  /** `themeUpdatedAt`: rompe la caché de los íconos cuando cambian. */
  version: number;
};

/**
 * Archivos de la app que, en un dominio propio, se sirven con la marca de la bodega. Las mismas
 * rutas que enlaza el `<head>` de Next (convención de archivos de `src/app`), así que la página no
 * cambia: el proxy decide por host. En la plataforma siguen siendo los estáticos de Runa Stock.
 */
const BRAND_ASSETS: Record<string, { asset: string; needs: "icons" | "manifest" }> = {
  "/manifest.webmanifest": { asset: "manifest", needs: "manifest" },
  "/favicon.ico": { asset: "favicon", needs: "icons" },
  "/icon.png": { asset: "icon-192", needs: "icons" },
  "/apple-icon.png": { asset: "apple", needs: "icons" },
};

/** `/api/brand/{wid}/{archivo}` si el archivo es de la marca de la bodega; si no, `null`. */
export function brandAssetPath(pathname: string, app: DomainBrandApp | null): string | null {
  const entry = BRAND_ASSETS[pathname];
  if (!entry || !app || !app[entry.needs]) return null;
  return `/api/brand/${encodeURIComponent(app.workspaceId)}/${entry.asset}`;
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
