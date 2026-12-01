import type { Metadata } from "next";
import { connection } from "next/server";
import { brandMetadata, loadBrandMeta } from "@/entities/workspace/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";

/**
 * Metadatos con la marca de la bodega en todo `/{slug}/…` (1.1.10): en su dominio propio la vista
 * previa al compartir (WhatsApp, Facebook, Telegram) y el título dicen el nombre de la bodega, no
 * "Runa Stock". Con `cacheComponents` los metadatos que leen `params` se resuelven al pedir la
 * página: a un navegador le llegan en streaming y a los bots que no ejecutan JavaScript
 * (`WhatsApp`, `facebookexternalhit`, `Twitterbot`…) Next se los espera en el `<head>`.
 */
export async function generateMetadata({ params }: LayoutProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  // A propósito en cada petición: la caché de `loadBrandMeta` usa el reloj y Firestore.
  await connection();
  const db = getAdminFirestore();
  if (!db) return {};
  const meta = await loadBrandMeta(db, decodeURIComponent(slug));
  return meta ? brandMetadata(meta) : {};
}

export default function SlugLayout({ children }: LayoutProps<"/[slug]">) {
  return children;
}
