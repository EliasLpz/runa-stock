import type { Metadata } from "next";
import { defaultShareDescription } from "../model/theme";

/**
 * Lo mínimo de la bodega para sus metadatos (Marca por dominio, 1.1.10): nombre, logo y la
 * descripción al compartir. Lo lee `loadBrandMeta` (servidor) y lo usa `src/app/[slug]`.
 */
export type BrandMeta = {
  workspaceId: string;
  slug: string;
  name: string;
  /** Imagen de la vista previa: el ícono de la app (PNG) o, si no hay, el logo. */
  logoUrl: string | null;
  /** La que la bodega escribió en Marca (1.2.3), o `null`. */
  shareDescription: string | null;
};

/** Texto de la vista previa: el de la bodega o uno general que sirve a la tienda y al acceso. */
export function brandDescription(meta: Pick<BrandMeta, "name" | "shareDescription">): string {
  return meta.shareDescription || defaultShareDescription(meta.name);
}

/**
 * Metadatos de todo `/{slug}/…` con la marca de la bodega, sin "Runa Stock": título y plantilla,
 * Open Graph y Twitter (la vista previa de WhatsApp, Facebook, Telegram…), nombre de la app y el
 * título de iOS al "Agregar a inicio". `next` reemplaza estos objetos completos (no los fusiona con
 * los del layout raíz), por eso van enteros.
 */
export function brandMetadata(meta: BrandMeta): Metadata {
  const description = brandDescription(meta);
  const images = meta.logoUrl ? [{ url: meta.logoUrl, alt: meta.name }] : undefined;
  return {
    // `absolute`: sin él, el `default` hereda la plantilla del layout raíz ("… · Runa Stock").
    title: { absolute: meta.name, template: `%s · ${meta.name}` },
    description,
    applicationName: meta.name,
    appleWebApp: { capable: true, title: meta.name, statusBarStyle: "black-translucent" },
    openGraph: {
      type: "website",
      locale: "es_MX",
      siteName: meta.name,
      title: meta.name,
      description,
      images,
    },
    twitter: { card: "summary", title: meta.name, description, images },
  };
}
