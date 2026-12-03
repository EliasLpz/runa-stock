import "server-only";
import { connection } from "next/server";
import { isPlatformHost, normalizeHostname, resolveDomainTarget } from "@/entities/domain/server";
import { getFeatureFlagsOnServer } from "@/entities/feature-flags/server";
import {
  catalogFeedXml,
  loadFeedProducts,
  loadListings,
  refreshListings,
  resolvePublicStore,
} from "@/entities/storefront/server";
import type { Listing } from "@/entities/storefront/model/schema";
import { getAdminFirestore } from "@/shared/api/firebase-admin";

const ONLY_DOMAIN =
  "El catálogo sólo se publica en el dominio propio de la tienda (Ajustes → Tienda).";

function notFound(message = "No encontrado") {
  return new Response(message, {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/**
 * Archivo de catálogo de una tienda (Fase 23, D-23.1 a D-23.7) para Meta y Google. Sólo en el
 * dominio propio de esa bodega: en la plataforma (o en el dominio de otra) da 404. Con el Admin
 * SDK (FIX-2018) y la vitrina al día, igual que la tienda pública.
 */
export async function catalogFeedResponse(
  request: Request,
  slug: string,
  branchSlug: string | null,
): Promise<Response> {
  await connection();
  const db = getAdminFirestore();
  if (!db) return new Response("Sin servicio", { status: 503 });
  const rawHost = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "")
    .split(",")[0]!
    .trim();
  const hostname = normalizeHostname(rawHost);
  if (!hostname || isPlatformHost(hostname, process.env.NEXT_PUBLIC_APP_URL)) {
    return notFound(ONLY_DOMAIN);
  }
  const target = await resolveDomainTarget(db, hostname);
  if (!target || target.slug !== slug) return notFound(ONLY_DOMAIN);
  const found = await resolvePublicStore(db, slug, branchSlug);
  if (!found) return notFound();
  const flags = await getFeatureFlagsOnServer(found);
  if (flags && !flags.enableStorefronts) return notFound();

  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwarded || new URL(request.url).protocol.replace(":", "") || "https";
  const origin = `${protocol}://${rawHost}`;
  const storeUrl = branchSlug
    ? `${origin}/p/${encodeURIComponent(branchSlug)}`
    : found.domainPath
      ? `${origin}/${found.domainPath}`
      : `${origin}/`;

  const { storefront } = found;
  let listings: Listing[] = [];
  if (storefront.isOpen) {
    await refreshListings(db, storefront);
    listings = await loadListings(db, storefront);
  }
  const products = await loadFeedProducts(
    db,
    storefront.workspaceId,
    listings.map((listing) => listing.productId),
  );
  const xml = catalogFeedXml(
    { title: storefront.title, businessName: found.businessName, storeUrl },
    listings.map((listing) => ({ ...listing, condition: listing.condition ?? "good" })),
    products,
  );
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      // Meta lo lee cada hora o cada día: 15 minutos de caché bastan (D-23.7).
      "Cache-Control": "public, max-age=900, s-maxage=900",
    },
  });
}
