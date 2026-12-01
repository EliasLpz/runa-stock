import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import {
  parseFeatureOverrides,
  parseFeatureFlags,
  resolveFeatureFlags,
} from "@/entities/feature-flags/model/feature-flags";
import { hasCustomApp } from "@/entities/workspace/lib/brand-manifest";
import { parseTheme } from "@/entities/workspace/model/theme";
import { devDomains } from "./lib/dev-domains";
import type { DomainBrandApp, DomainRoute } from "./lib/rewrite";

/** Punto de entrada **sólo de servidor** de los dominios (FIX-2018): Admin SDK, nunca el cliente. */
export {
  brandAssetPath,
  HEAD_METADATA_MARKER,
  isPagePath,
  isPublicSlugPage,
  isPlatformHost,
  platformSlugFromPath,
  rewriteForDomain,
  type DomainBrandApp,
  type DomainRoute,
} from "./lib/rewrite";
export { normalizeHostname } from "./model/schema";

export type DomainTarget = DomainRoute & {
  workspaceId: string;
  /** App instalable con la marca de la bodega (1.2.0), o `null` si se queda la de Runa Stock. */
  brandApp: DomainBrandApp | null;
};

/** Caché corta del mapa de dominios (D-14.2): una lectura por host y por minuto en cada
 * instancia. Lo que no es dominio de nadie también se guarda, para no leer en cada petición.
 * Por eso abrir o cerrar la tienda tarda hasta un minuto en cambiar la raíz del dominio. */
const TTL_MS = 60_000;
const cache = new Map<string, { value: DomainTarget | null; expires: number }>();

/** El dueño de un dominio: el alta en `domains` o, sólo en desarrollo, `NEXT_PUBLIC_DEV_DOMAINS`. */
async function domainOwner(db: Firestore, hostname: string): Promise<string | null> {
  const devSlug = devDomains().get(hostname);
  if (devSlug) {
    const owner = (await db.collection("usernames").doc(devSlug).get()).data()?.ownerId;
    if (typeof owner === "string") return owner;
    devWarn(`${hostname} → "${devSlug}": no hay bodega con ese enlace en este proyecto.`);
    return null;
  }
  const domain = (await db.collection("domains").doc(hostname).get()).data();
  if (!domain || domain.status !== "active" || typeof domain.workspaceId !== "string") return null;
  return domain.workspaceId;
}

async function lookup(db: Firestore, hostname: string): Promise<DomainTarget | null> {
  const workspaceId = await domainOwner(db, hostname);
  if (!workspaceId) return null;
  const workspace = (await db.collection("workspaces").doc(workspaceId).get()).data();
  if (!workspace || workspace.status !== "active" || typeof workspace.username !== "string") {
    if (devDomains().has(hostname)) {
      devWarn(`${hostname}: la bodega ${workspaceId} no existe o no está activa.`);
    }
    return null;
  }
  // La tienda principal decide la raíz: abierta, es la tienda; cerrada o con ruta propia, el login.
  const [storefront, flags] = await Promise.all([
    db.collection("storefronts").doc(`${workspaceId}__main`).get(),
    db.collection("appConfig").doc("featureFlags").get(),
  ]);
  const store = storefront.data();
  // D-15.4: con las tiendas apagadas (global o de la bodega) la tienda da 404; la raíz, al login.
  const enabled = resolveFeatureFlags(parseFeatureFlags(flags.data()), {
    featureOverrides: parseFeatureOverrides(workspace.featureOverrides),
  }).enableStorefronts;
  const storePath =
    typeof store?.domainPath === "string" && store.domainPath ? store.domainPath : null;
  const theme = parseTheme(workspace.theme);
  const brandApp: DomainBrandApp | null = hasCustomApp(theme)
    ? {
        workspaceId,
        icons: theme.appIcon !== null,
        manifest: true,
        version: typeof workspace.themeUpdatedAt === "number" ? workspace.themeUpdatedAt : 0,
      }
    : null;
  return {
    workspaceId,
    slug: workspace.username,
    storeOpen: enabled && store?.isOpen === true,
    storePath,
    brandApp,
  };
}

/**
 * La bodega de un dominio propio activo (y con la bodega activa), o `null`. `www.cdr.com` cae a
 * `cdr.com` si no se dio de alta aparte. Un error de lectura no tumba el sitio: se trata como
 * dominio desconocido y no se guarda en caché.
 */
export async function resolveDomainTarget(
  db: Firestore,
  hostname: string,
  now = Date.now(),
): Promise<DomainTarget | null> {
  const cached = cache.get(hostname);
  if (cached && cached.expires > now) return cached.value;
  try {
    let value = await lookup(db, hostname);
    if (!value && hostname.startsWith("www.")) value = await lookup(db, hostname.slice(4));
    cache.set(hostname, { value, expires: now + TTL_MS });
    return value;
  } catch (error) {
    if (devDomains().has(hostname)) devWarn(`${hostname}: no se pudo leer Firestore (${error}).`);
    return null;
  }
}

/** Sólo con `NEXT_PUBLIC_DEV_DOMAINS`: por qué el dominio de prueba cae a la landing. */
function devWarn(message: string): void {
  console.warn(`[NEXT_PUBLIC_DEV_DOMAINS] ${message} Se muestra la landing.`);
}

/**
 * ¿La bodega tiene dominio propio activo? (1.2.6) Lo que sólo aplica con dominio (app instalable,
 * descripción al compartir, ruta de la tienda) se ignora al guardar si no lo tiene, aunque alguien
 * habilite el campo desde el navegador. En desarrollo cuentan los de `NEXT_PUBLIC_DEV_DOMAINS`.
 */
export async function workspaceHasDomain(
  db: Firestore,
  workspaceId: string,
  slug: string | null,
): Promise<boolean> {
  if (slug && [...devDomains().values()].includes(slug)) return true;
  const found = await db
    .collection("domains")
    .where("workspaceId", "==", workspaceId)
    .where("status", "==", "active")
    .limit(1)
    .get();
  return !found.empty;
}

/** Para pruebas. */
export function clearDomainCache(): void {
  cache.clear();
}
