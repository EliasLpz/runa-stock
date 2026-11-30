import "server-only";
import type { Firestore } from "firebase-admin/firestore";

/** Punto de entrada **sólo de servidor** de los dominios (FIX-2018): Admin SDK, nunca el cliente. */
export { isPlatformHost, rewriteForDomain } from "./lib/rewrite";
export { normalizeHostname } from "./model/schema";

export type DomainTarget = { workspaceId: string; slug: string };

/** Caché corta del mapa de dominios (D-14.2): una lectura por host y por minuto en cada
 * instancia. Lo que no es dominio de nadie también se guarda, para no leer en cada petición. */
const TTL_MS = 60_000;
const cache = new Map<string, { value: DomainTarget | null; expires: number }>();

async function lookup(db: Firestore, hostname: string): Promise<DomainTarget | null> {
  const domain = (await db.collection("domains").doc(hostname).get()).data();
  if (!domain || domain.status !== "active" || typeof domain.workspaceId !== "string") return null;
  const workspace = (await db.collection("workspaces").doc(domain.workspaceId).get()).data();
  if (!workspace || workspace.status !== "active" || typeof workspace.username !== "string") {
    return null;
  }
  return { workspaceId: domain.workspaceId, slug: workspace.username };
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
  } catch {
    return null;
  }
}

/** Para pruebas. */
export function clearDomainCache(): void {
  cache.clear();
}
