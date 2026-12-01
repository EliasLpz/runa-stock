import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import type { BrandMeta } from "../lib/brand-metadata";
import { parseTheme } from "../model/theme";

/**
 * Caché corta por enlace, igual que la de dominios (D-14.2): los metadatos se piden en cada
 * navegación del panel y no cambian casi nunca. Un cambio de nombre o de logo tarda hasta un
 * minuto en verse en el título y en la vista previa.
 */
const TTL_MS = 60_000;
const cache = new Map<string, { value: BrandMeta | null; expires: number }>();

async function lookup(db: Firestore, slug: string): Promise<BrandMeta | null> {
  const owner = (await db.collection("usernames").doc(slug).get()).data()?.ownerId;
  if (typeof owner !== "string") return null;
  const [workspaceSnap, storefrontSnap] = await Promise.all([
    db.collection("workspaces").doc(owner).get(),
    db.collection("storefronts").doc(`${owner}__main`).get(),
  ]);
  const workspace = workspaceSnap.data();
  if (!workspace || workspace.status !== "active") return null;
  const name = typeof workspace.name === "string" && workspace.name.trim() ? workspace.name : slug;
  const theme = parseTheme(workspace.theme);
  return {
    workspaceId: owner,
    slug,
    name: name.trim(),
    // El ícono de la app es PNG cuadrado: WhatsApp lo pinta seguro; el logo suele ser WebP.
    logoUrl: theme.appIcon?.icon512 ?? theme.logoUrl,
    storeOpen: storefrontSnap.data()?.isOpen === true,
  };
}

/**
 * Nombre, logo y tienda de la bodega de un enlace, o `null` (no existe o no está activa: se quedan
 * los metadatos de Runa Stock). Un error de lectura no tumba la página ni se guarda en caché.
 */
export async function loadBrandMeta(
  db: Firestore,
  slug: string,
  now = Date.now(),
): Promise<BrandMeta | null> {
  const cached = cache.get(slug);
  if (cached && cached.expires > now) return cached.value;
  try {
    const value = await lookup(db, slug);
    cache.set(slug, { value, expires: now + TTL_MS });
    return value;
  } catch {
    return null;
  }
}

/** Para pruebas. */
export function clearBrandMetaCache(): void {
  cache.clear();
}
