import "server-only";
import { connection } from "next/server";
import { getFeatureFlagsOnServer } from "@/entities/feature-flags/server";
import {
  loadListings,
  refreshListings,
  resolvePublicStore,
  type PublicStore,
} from "@/entities/storefront/server";
import type { Listing } from "@/entities/storefront/model/schema";
import { collectsOnOrder, getPaymentProvider } from "@/entities/payment/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import type { PublicStoreProps } from "@/widgets/storefront";

/**
 * Lo que necesita la tienda pública (D-12.5): con el Admin SDK, nunca el cliente (FIX-2018). La
 * vitrina se pone al día antes de leerla (D-12.6). `null` = 404.
 */
export async function loadPublicStore(
  slug: string,
  branchSlug: string | null,
): Promise<{ store: PublicStoreProps; listings: Listing[] } | null> {
  await connection();
  const db = getAdminFirestore();
  if (!db) return null;
  const found: PublicStore | null = await resolvePublicStore(db, slug, branchSlug);
  if (!found) return null;
  // D-15.4 y D-18.1: la bodega sólo puede apagar; el apagado global gana siempre.
  const flags = await getFeatureFlagsOnServer(found);
  if (flags && !flags.enableStorefronts) return null;
  const { storefront } = found;
  // Fase 18 (D-18.9): envío y cobro al pedir van con la bandera de cobro en línea de la bodega.
  const online = Boolean(flags?.enableOnlinePayments);
  // Con la bandera, la tienda muestra cómo se entrega aunque sólo sea "Recoger" (D-P10).
  const showsFulfillment =
    online && (storefront.fulfillment.pickup.enabled || storefront.fulfillment.delivery.enabled);
  const collect =
    online && storefront.isOpen
      ? await collectsOnOrder(db, storefront.workspaceId, storefront.locationId, getPaymentProvider)
      : null;
  let listings: Listing[] = [];
  if (storefront.isOpen) {
    await refreshListings(db, storefront);
    listings = await loadListings(db, storefront);
  }
  return {
    store: {
      workspaceId: storefront.workspaceId,
      locationId: storefront.locationId,
      storefrontId: storefront.id,
      slug,
      title: storefront.title,
      businessName: found.businessName,
      locationName: found.locationName,
      isOpen: storefront.isOpen,
      whatsapp: storefront.whatsapp,
      message: storefront.message,
      theme: found.theme,
      // Con ruta propia en el dominio, el personal entra por la raíz: el botón sobra (y confunde).
      showLogin: !found.domainPath,
      fulfillment: showsFulfillment
        ? { pickup: storefront.fulfillment.pickup, delivery: storefront.fulfillment.delivery }
        : null,
      payOnOrder: collect
        ? { acceptDelayed: collect.acceptDelayed, minCents: collect.minCents }
        : null,
    },
    listings: listings.map((listing) => ({
      id: listing.id,
      storefrontId: listing.storefrontId,
      productId: listing.productId,
      condition: listing.condition ?? "good",
      name: listing.name,
      category: listing.category,
      image: listing.image,
      qty: listing.qty,
      detailQty: listing.detailQty,
      conditionQty: listing.conditionQty ?? {},
      priceCents: listing.priceCents,
      publicPriceCents: listing.publicPriceCents,
      published: listing.published,
    })),
  };
}
