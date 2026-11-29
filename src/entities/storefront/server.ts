import "server-only";
import type { DocumentData, Firestore } from "firebase-admin/firestore";
import { InventoryError, num, productLabel, text, type Actor } from "@/entities/inventory/server";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { logger } from "@/shared/lib/logger";
import {
  parseFeatureOverrides,
  type FeatureOverrides,
} from "@/entities/feature-flags/model/feature-flags";
import { parseTheme, type WorkspaceTheme } from "@/entities/workspace/model/theme";
import {
  isListed,
  listingId,
  storefrontId,
  storefrontSchema,
  STOREFRONT_CONDITIONS,
  type Listing,
  type Storefront,
  type StorefrontInput,
} from "./model/schema";

/** Punto de entrada **sólo de servidor** de la tienda (FIX-2018): Admin SDK, nunca el cliente. */
export { storefrontInputSchema } from "./model/schema";

type Data = DocumentData;

function refs(db: Firestore) {
  return {
    storefront: (id: string) => db.collection("storefronts").doc(id),
    storefronts: () => db.collection("storefronts"),
    listing: (id: string) => db.collection("publicListings").doc(id),
    listings: () => db.collection("publicListings"),
    workspace: (wid: string) => db.collection("workspaces").doc(wid),
  };
}

export function parseStorefront(id: string, data: Data | undefined): Storefront | null {
  if (!data) return null;
  const parsed = storefrontSchema.safeParse({ ...data, id });
  return parsed.success ? parsed.data : null;
}

// ------------------------------------------------------------------------------ vitrina

/** Producto + existencias de una ubicación → lo que se publica (sin costos ni precio a punto). */
function buildListing(
  storefront: Storefront,
  productId: string,
  product: Data | undefined,
  qtyByCondition: Record<string, number>,
): Omit<Listing, "id"> & { workspaceId: string; locationId: string; updatedAt: number } {
  const item = storefront.items[productId];
  const published =
    product !== undefined &&
    !product.archivedAt &&
    // Puerta del catálogo (Ajustes 2): apagado ahí, no sale en ninguna tienda.
    product.onlineVisible !== false &&
    (storefront.publishMode === "all" ? item?.published !== false : item?.published === true);
  const images = Array.isArray(product?.images) ? (product.images as unknown[]) : [];
  const publicPrice =
    typeof product?.publicPriceCents === "number" ? product.publicPriceCents : null;
  const good = Math.max(0, qtyByCondition.good ?? 0);
  const detail = Math.max(0, qtyByCondition.detail ?? 0);
  return {
    storefrontId: storefront.id,
    workspaceId: storefront.workspaceId,
    locationId: storefront.locationId,
    productId,
    name: product ? productLabel(product) : "",
    category: text(product?.category),
    image: typeof images[0] === "string" ? images[0] : null,
    qty: good + detail,
    detailQty: detail,
    priceCents: item?.priceCents ?? publicPrice,
    publicPriceCents: publicPrice,
    published,
    updatedAt: Date.now(),
  };
}

/**
 * Rehace la vitrina de una tienda (D-12.6). Sin `productIds`, entera (al guardar la configuración
 * o la primera vez); con ellos, sólo esos productos. Lo agotado queda con `qty: 0` (no se muestra).
 */
export async function rebuildListings(
  db: Firestore,
  storefront: Storefront,
  productIds: string[] | null,
  builtAt: number,
): Promise<void> {
  const r = refs(db);
  const root = r.workspace(storefront.workspaceId);
  const qty = new Map<string, Record<string, number>>();
  const add = (data: Data | undefined) => {
    if (!data || !STOREFRONT_CONDITIONS.includes(data.condition)) return;
    const row = qty.get(String(data.productId)) ?? {};
    row[String(data.condition)] = (row[String(data.condition)] ?? 0) + num(data.qty);
    qty.set(String(data.productId), row);
  };

  let ids: string[];
  if (productIds === null) {
    const stock = await root
      .collection("stock")
      .where("locationId", "==", storefront.locationId)
      .get();
    stock.docs.forEach((document) => add(document.data()));
    const existing = await r.listings().where("storefrontId", "==", storefront.id).get();
    ids = [
      ...new Set([
        ...qty.keys(),
        ...existing.docs.map((document) => String(document.data().productId)),
        ...Object.keys(storefront.items),
      ]),
    ];
  } else {
    ids = [...new Set(productIds)];
    const rows = await Promise.all(
      ids.flatMap((productId) =>
        STOREFRONT_CONDITIONS.map((condition) =>
          root
            .collection("stock")
            .doc(`${productId}__${condition}__${storefront.locationId}`)
            .get(),
        ),
      ),
    );
    rows.forEach((snapshot) => add(snapshot.data()));
  }
  const products = await Promise.all(ids.map((id) => root.collection("products").doc(id).get()));

  for (let start = 0; start < ids.length; start += 400) {
    const batch = db.batch();
    ids.slice(start, start + 400).forEach((productId, index) => {
      const product = products[start + index]?.data();
      batch.set(
        r.listing(listingId(storefront.workspaceId, storefront.locationId, productId)),
        buildListing(storefront, productId, product, qty.get(productId) ?? {}),
      );
    });
    await batch.commit();
  }
  await r.storefront(storefront.id).update({ listingsBuiltAt: builtAt });
}

/**
 * Vitrina al día sin tocar cada ruta que mueve stock (D-12.6): al abrir la tienda se buscan las
 * existencias y productos cambiados desde el último armado y sólo esos se rehacen.
 */
export async function refreshListings(db: Firestore, storefront: Storefront): Promise<void> {
  const now = Date.now();
  if (storefront.listingsBuiltAt === null) {
    await rebuildListings(db, storefront, null, now);
    return;
  }
  const root = refs(db).workspace(storefront.workspaceId);
  const since = storefront.listingsBuiltAt;
  const [stock, products] = await Promise.all([
    root
      .collection("stock")
      .where("locationId", "==", storefront.locationId)
      .where("updatedAt", ">=", since)
      .get(),
    root.collection("products").where("updatedAt", ">=", since).get(),
  ]);
  const changed = [
    ...stock.docs.map((document) => String(document.data().productId)),
    ...products.docs.map((document) => document.id),
  ];
  if (changed.length > 0) await rebuildListings(db, storefront, changed, now);
}

export async function loadListings(db: Firestore, storefront: Storefront): Promise<Listing[]> {
  const snapshot = await refs(db).listings().where("storefrontId", "==", storefront.id).get();
  return snapshot.docs
    .map((document) => ({ id: document.id, ...document.data() }) as Listing)
    .filter(isListed)
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

// ------------------------------------------------------------------------------ tienda pública

export type PublicStore = {
  storefront: Storefront;
  businessName: string;
  locationName: string;
  /** Marca de la bodega (D-13.5): los puntos la heredan. */
  theme: WorkspaceTheme;
  /** Banderas propias de la bodega (D-15.1), para apagar su tienda aunque la global siga. */
  featureOverrides: FeatureOverrides;
};

/**
 * La tienda de `/{slug}` (principal) o `/{slug}/p/{branchSlug}` (punto). `null` si la bodega no
 * existe, no está activa, el punto no está activo o nunca se configuró la tienda.
 */
export async function resolvePublicStore(
  db: Firestore,
  slug: string,
  branchSlug: string | null,
): Promise<PublicStore | null> {
  const r = refs(db);
  const owner = (await db.collection("usernames").doc(slug).get()).data()?.ownerId;
  if (typeof owner !== "string") return null;
  const workspace = (await r.workspace(owner).get()).data();
  if (!workspace || workspace.status !== "active") return null;

  let storefront: Storefront | null;
  let locationName = "Bodega principal";
  if (branchSlug === null) {
    const id = storefrontId(owner, MAIN_LOCATION_ID);
    const data = (await r.storefront(id).get()).data();
    storefront = parseStorefront(id, data);
    if (data && !storefront) {
      logger.serverError("resolvePublicStore", new Error("Tienda principal ilegible"), {
        workspaceId: owner,
      });
    }
    // La bodega existe pero su tienda no se ha guardado (o no se lee): sale "cerrada" con su
    // nombre en vez de un 404, que parecía enlace roto (Ajustes 4).
    storefront ??= {
      id,
      workspaceId: owner,
      workspaceSlug: slug,
      locationId: MAIN_LOCATION_ID,
      branchSlug: null,
      title: text(workspace.name) ?? "Tienda",
      isOpen: false,
      whatsapp: null,
      message: null,
      publishMode: "all",
      items: {},
      listingsBuiltAt: null,
    };
  } else {
    const found = await r
      .storefronts()
      .where("workspaceId", "==", owner)
      .where("branchSlug", "==", branchSlug)
      .limit(1)
      .get();
    const document = found.docs[0];
    storefront = document ? parseStorefront(document.id, document.data()) : null;
    if (storefront) {
      const branch = (
        await r.workspace(owner).collection("branches").doc(storefront.locationId).get()
      ).data();
      if (!branch || branch.status !== "active") return null;
      locationName = text(branch.name) ?? "Punto";
    }
  }
  if (!storefront) return null;
  return {
    storefront,
    businessName: text(workspace.name) ?? "Tienda",
    locationName,
    theme: parseTheme(workspace.theme),
    featureOverrides: parseFeatureOverrides(workspace.featureOverrides),
  };
}

/** El ticket para su página de seguimiento (el id largo hace de llave). */
export async function loadTrackedTicket(
  db: Firestore,
  workspaceId: string,
  ticketId: string,
): Promise<Data | null> {
  const snapshot = await refs(db).workspace(workspaceId).collection("tickets").doc(ticketId).get();
  return snapshot.exists ? (snapshot.data() ?? null) : null;
}

// ------------------------------------------------------------------------------ configurar

/**
 * Productos cuya publicación o precio de vitrina cambió entre dos configuraciones. `null` si
 * cambió el modo ("todo"/"elegir"): eso mueve a todos y la vitrina se rehace entera.
 */
export function changedItems(before: Storefront, after: Storefront): string[] | null {
  if (before.publishMode !== after.publishMode) return null;
  const ids = new Set([...Object.keys(before.items), ...Object.keys(after.items)]);
  return [...ids].filter((productId) => {
    const a = before.items[productId];
    const b = after.items[productId];
    return a?.published !== b?.published || (a?.priceCents ?? null) !== (b?.priceCents ?? null);
  });
}

/**
 * Guarda la tienda de una ubicación (D-12.4) y rehace su vitrina completa. El punto lleva un
 * `branchSlug` único en la bodega; la principal no.
 */
export async function saveStorefront(
  db: Firestore,
  input: Actor & { workspaceId: string; storefront: StorefrontInput },
): Promise<{ storefrontId: string }> {
  const r = refs(db);
  const { storefront } = input;
  const atMain = storefront.locationId === MAIN_LOCATION_ID;
  const workspace = (await r.workspace(input.workspaceId).get()).data();
  if (!workspace) throw new InventoryError(404, "La bodega no existe");
  if (!atMain) {
    const branch = (
      await r.workspace(input.workspaceId).collection("branches").doc(storefront.locationId).get()
    ).data();
    if (!branch) throw new InventoryError(404, "El punto no existe");
    if (!storefront.branchSlug) {
      throw new InventoryError(400, "Elige la dirección de la tienda del punto");
    }
    const taken = await r
      .storefronts()
      .where("workspaceId", "==", input.workspaceId)
      .where("branchSlug", "==", storefront.branchSlug)
      .get();
    if (taken.docs.some((document) => document.data().locationId !== storefront.locationId)) {
      throw new InventoryError(409, "Esa dirección ya la usa otro punto");
    }
  }
  const id = storefrontId(input.workspaceId, storefront.locationId);
  const now = Date.now();
  const previous = (await r.storefront(id).get()).data();
  const data = {
    workspaceId: input.workspaceId,
    workspaceSlug: text(workspace.username) ?? input.workspaceId,
    locationId: storefront.locationId,
    branchSlug: atMain ? null : storefront.branchSlug,
    title: storefront.title,
    isOpen: storefront.isOpen,
    whatsapp: storefront.whatsapp,
    message: storefront.message,
    publishMode: storefront.publishMode,
    items: storefront.items,
    listingsBuiltAt: num(previous?.listingsBuiltAt) || null,
    updatedAt: now,
    updatedByName: input.actorName,
  };
  await r.storefront(id).set(data);
  const parsed = parseStorefront(id, data);
  if (parsed) {
    const before = previous ? parseStorefront(id, previous) : null;
    const changed = before ? changedItems(before, parsed) : null;
    if (changed === null || parsed.listingsBuiltAt === null) {
      await rebuildListings(db, parsed, null, now);
    } else if (changed.length > 0) {
      // Sólo lo que cambió (Ajustes 2): con miles de productos, rehacer la vitrina entera en cada
      // guardado eran miles de escrituras. El sello no avanza: lo que se movió desde el último
      // armado lo sigue recogiendo `refreshListings`.
      await rebuildListings(db, parsed, changed, parsed.listingsBuiltAt);
    }
  }
  return { storefrontId: id };
}
