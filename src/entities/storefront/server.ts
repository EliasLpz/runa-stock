import "server-only";
import type { DocumentData, Firestore } from "firebase-admin/firestore";
import { InventoryError, num, productLabel, text, type Actor } from "@/entities/inventory/server";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { logger } from "@/shared/lib/logger";
import {
  parseFeatureOverrides,
  parseFeaturePilots,
  type FeatureOverrides,
  type PilotableFlagKey,
} from "@/entities/feature-flags/model/feature-flags";
import { parseTheme, type WorkspaceTheme } from "@/entities/workspace/model/theme";
import {
  isListed,
  isOfferedIn,
  LISTINGS_VERSION,
  listingId,
  storefrontId,
  storefrontItemKey,
  DEFAULT_STOREFRONT_CONDITIONS,
  storefrontSchema,
  STOREFRONT_CONDITIONS,
  type Listing,
  type Storefront,
  type StorefrontCondition,
  type StorefrontInput,
  type StorefrontItemsInput,
} from "./model/schema";
import { DEFAULT_FULFILLMENT, type FulfillmentInput } from "./model/fulfillment";
import { feedSummary, type FeedProduct } from "./model/feed";

/** Punto de entrada **sólo de servidor** de la tienda (FIX-2018): Admin SDK, nunca el cliente. */
export { storefrontInputSchema, storefrontItemsInputSchema } from "./model/schema";
export { fulfillmentInputSchema } from "./model/fulfillment";
export { catalogFeedXml } from "./model/feed";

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

/**
 * Producto en una calidad + sus existencias → el artículo que se publica (sin costos ni precio a
 * punto). Uno por calidad desde Ajustes 9: el mouse bueno y el de piezas no comparten tarjeta ni
 * precio.
 */
function buildListing(
  storefront: Storefront,
  productId: string,
  product: Data | undefined,
  condition: StorefrontCondition,
  qty: number,
  priceCents: number | null,
): Omit<Listing, "id"> & { workspaceId: string; locationId: string; updatedAt: number } {
  // Cada lugar decide lo suyo en Existencias, por calidad.
  const published =
    product !== undefined &&
    !product.archivedAt &&
    isOfferedIn(storefront, productId, product, storefront.locationId, condition);
  const images = Array.isArray(product?.images) ? (product.images as unknown[]) : [];
  const publicPrice =
    typeof product?.publicPriceCents === "number" ? product.publicPriceCents : null;
  return {
    storefrontId: storefront.id,
    workspaceId: storefront.workspaceId,
    locationId: storefront.locationId,
    productId,
    condition,
    name: product ? productLabel(product) : "",
    category: text(product?.category),
    image: typeof images[0] === "string" ? images[0] : null,
    qty,
    detailQty: condition === "detail" ? qty : 0,
    conditionQty: { [condition]: qty },
    priceCents,
    // El público tachado sólo tiene sentido junto a lo nuevo y lo bueno (Fase 26).
    publicPriceCents: condition === "good" || condition === "new" ? publicPrice : null,
    published,
    updatedAt: Date.now(),
  };
}

/**
 * Precios de la ubicación por producto y calidad (Ajustes 9): los de Existencias
 * (`locationPrices`, también en la principal) y, en la principal, el preferente del catálogo.
 * `priceOf` resuelve la cadena: el de esa calidad → el de la buena → el público → el preferente
 * (Fase 27: la tienda vende al público; el preferente sólo respalda a un producto sin público).
 */
async function locationPrices(
  db: Firestore,
  storefront: Storefront,
  productIds: string[],
): Promise<
  (productId: string, condition: StorefrontCondition, publicCents: number | null) => number | null
> {
  const root = refs(db).workspace(storefront.workspaceId);
  const atMain = storefront.locationId === MAIN_LOCATION_ID;
  const [own, direct] = await Promise.all([
    root.collection("locationPrices").where("locationId", "==", storefront.locationId).get(),
    atMain
      ? Promise.all(
          productIds.map((productId) => root.collection("productPricing").doc(productId).get()),
        )
      : Promise.resolve([]),
  ]);
  const prices = new Map<string, number>();
  for (const document of own.docs) {
    const data = document.data();
    if (typeof data.priceCents !== "number") continue;
    const condition = typeof data.condition === "string" ? data.condition : null;
    prices.set(
      condition ? `${data.productId}__${condition}` : String(data.productId),
      data.priceCents,
    );
  }
  const directs = new Map<string, number>();
  direct.forEach((document, index) => {
    const cents = document.data()?.directPriceCents;
    if (typeof cents === "number") directs.set(productIds[index] ?? "", cents);
  });
  return (productId, condition, publicCents) =>
    (condition === "good" ? undefined : prices.get(`${productId}__${condition}`)) ??
    prices.get(productId) ??
    // Fase 27: la tienda vende al público; el preferente es de los clientes marcados y sólo
    // respalda a un producto sin precio público.
    publicCents ??
    directs.get(productId) ??
    null;
}

/**
 * Rehace la vitrina de una tienda (D-12.6). Sin `productIds`, entera (al guardar la configuración
 * o la primera vez); con ellos, sólo esos productos. Desde Ajustes 9 escribe un artículo por
 * producto y calidad con existencia (oculto si no sale, ver `isOfferedIn`); lo agotado y el
 * artículo de antes (uno por producto) se borran.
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
    if (!data || !(STOREFRONT_CONDITIONS as readonly string[]).includes(data.condition)) return;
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
        ...Object.keys(storefront.items).map((key) => key.split("__")[0] ?? key),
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
  const [products, priceOf] = await Promise.all([
    Promise.all(ids.map((id) => root.collection("products").doc(id).get())),
    locationPrices(db, storefront, ids),
  ]);
  // Hasta siete escrituras por producto (cinco calidades y el artículo de antes): 60 por lote.
  for (let start = 0; start < ids.length; start += 60) {
    const batch = db.batch();
    ids.slice(start, start + 60).forEach((productId, index) => {
      const product = products[start + index]?.data();
      const byCondition = qty.get(productId) ?? {};
      const { workspaceId, locationId } = storefront;
      batch.delete(r.listing(listingId(workspaceId, locationId, productId)));
      for (const condition of STOREFRONT_CONDITIONS) {
        const ref = r.listing(listingId(workspaceId, locationId, productId, condition));
        const pieces = Math.max(0, byCondition[condition] ?? 0);
        if (pieces === 0) {
          batch.delete(ref);
          continue;
        }
        const publicCents =
          typeof product?.publicPriceCents === "number" ? product.publicPriceCents : null;
        batch.set(
          ref,
          buildListing(
            storefront,
            productId,
            product,
            condition,
            pieces,
            priceOf(productId, condition, publicCents),
          ),
        );
      }
    });
    await batch.commit();
  }
  await r
    .storefront(storefront.id)
    .update(
      productIds === null
        ? { listingsBuiltAt: builtAt, listingsVersion: LISTINGS_VERSION }
        : { listingsBuiltAt: builtAt },
    );
}

/**
 * Vitrina al día sin tocar cada ruta que mueve stock (D-12.6): al abrir la tienda se buscan las
 * existencias, productos y precios cambiados desde el último armado y sólo esos se rehacen.
 */
export async function refreshListings(db: Firestore, storefront: Storefront): Promise<void> {
  const now = Date.now();
  if (storefront.listingsBuiltAt === null || storefront.listingsVersion < LISTINGS_VERSION) {
    await rebuildListings(db, storefront, null, now);
    return;
  }
  const root = refs(db).workspace(storefront.workspaceId);
  const since = storefront.listingsBuiltAt;
  const atMain = storefront.locationId === MAIN_LOCATION_ID;
  const [stock, products, prices, direct] = await Promise.all([
    root
      .collection("stock")
      .where("locationId", "==", storefront.locationId)
      .where("updatedAt", ">=", since)
      .get(),
    root.collection("products").where("updatedAt", ">=", since).get(),
    root
      .collection("locationPrices")
      .where("locationId", "==", storefront.locationId)
      .where("updatedAt", ">=", since)
      .get(),
    atMain ? root.collection("productPricing").where("updatedAt", ">=", since).get() : null,
  ]);
  const changed = [
    ...stock.docs.map((document) => String(document.data().productId)),
    ...products.docs.map((document) => document.id),
    ...prices.docs.map((document) => String(document.data().productId)),
    ...(direct?.docs.map((document) => document.id) ?? []),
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
  /** Pilotos de la bodega (D-18.1): la tienda pública resuelve igual que el panel. */
  featurePilots: PilotableFlagKey[];
  /**
   * Ruta de la tienda principal en el dominio propio. Con ella la raíz del dominio ya es el login
   * del personal y las tiendas de la bodega no enseñan el botón de iniciar sesión.
   */
  domainPath: string | null;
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
      domainPath: null,
      whatsapp: null,
      message: null,
      publishMode: "all",
      conditions: DEFAULT_STOREFRONT_CONDITIONS,
      items: {},
      listingsBuiltAt: null,
      listingsVersion: LISTINGS_VERSION,
      fulfillment: DEFAULT_FULFILLMENT,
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
  const domainPath =
    branchSlug === null
      ? storefront.domainPath
      : (parseStorefront(
          storefrontId(owner, MAIN_LOCATION_ID),
          (await r.storefront(storefrontId(owner, MAIN_LOCATION_ID)).get()).data(),
        )?.domainPath ?? null);
  return {
    storefront,
    domainPath,
    businessName: text(workspace.name) ?? "Tienda",
    locationName,
    theme: parseTheme(workspace.theme),
    featureOverrides: parseFeatureOverrides(workspace.featureOverrides),
    featurePilots: parseFeaturePilots(workspace.featurePilots),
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
  if ([...before.conditions].sort().join() !== [...after.conditions].sort().join()) return null;
  const ids = new Set([...Object.keys(before.items), ...Object.keys(after.items)]);
  return [...ids].filter((productId) => {
    const a = before.items[productId];
    const b = after.items[productId];
    return a?.published !== b?.published;
  });
}

/**
 * Guarda la tienda de una ubicación (D-12.4) y rehace su vitrina completa. El punto lleva un
 * `branchSlug` único en la bodega; la principal no.
 */
export async function saveStorefront(
  db: Firestore,
  input: Actor & {
    workspaceId: string;
    storefront: StorefrontInput;
    /** Con dominio propio activo (`workspaceHasDomain`); sin él, `domainPath` no cambia (1.2.6). */
    customDomain: boolean;
  },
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
    // Sólo la principal: los puntos no son la raíz del dominio.
    // Sin dominio propio la ruta se queda como estaba (el campo va deshabilitado en la UI).
    domainPath: atMain
      ? input.customDomain
        ? storefront.domainPath
        : typeof previous?.domainPath === "string"
          ? previous.domainPath
          : null
      : null,
    whatsapp: storefront.whatsapp,
    message: storefront.message,
    publishMode: storefront.publishMode,
    conditions: storefront.conditions,
    // Qué sale se marca en Existencias de cada lugar (Ajustes 9), no aquí: se conserva.
    items: (previous?.items as Record<string, unknown> | undefined) ?? {},
    listingsBuiltAt: num(previous?.listingsBuiltAt) || null,
    listingsVersion: num(previous?.listingsVersion) || 1,
    // La entrega se guarda en su pestaña (`saveFulfillment`): aquí se conserva.
    ...(previous?.fulfillment ? { fulfillment: previous.fulfillment } : {}),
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

/** Tienda guardada o, si nunca se guardó, la de arranque (cerrada) para poder marcar productos. */
async function storefrontForItems(
  db: Firestore,
  workspaceId: string,
  locationId: string,
): Promise<{ id: string; data: Data }> {
  const r = refs(db);
  const id = storefrontId(workspaceId, locationId);
  const existing = (await r.storefront(id).get()).data();
  if (existing) return { id, data: existing };
  const workspace = (await r.workspace(workspaceId).get()).data();
  if (!workspace) throw new InventoryError(404, "La bodega no existe");
  let title = text(workspace.name) ?? "Tienda";
  if (locationId !== MAIN_LOCATION_ID) {
    const branch = (
      await r.workspace(workspaceId).collection("branches").doc(locationId).get()
    ).data();
    if (!branch) throw new InventoryError(404, "El punto no existe");
    title = text(branch.name) ?? title;
  }
  return {
    id,
    data: {
      workspaceId,
      workspaceSlug: text(workspace.username) ?? workspaceId,
      locationId,
      branchSlug: null,
      title,
      isOpen: false,
      whatsapp: null,
      message: null,
      publishMode: "all",
      conditions: DEFAULT_STOREFRONT_CONDITIONS,
      items: {},
      listingsBuiltAt: null,
    },
  };
}

/**
 * Prende o apaga productos en la tienda de una ubicación (séptima tanda): desde Existencias en un
 * punto y desde Catálogo en la principal. Rehace sólo esos productos de la vitrina.
 */
export async function setStorefrontItems(
  db: Firestore,
  input: Actor & { workspaceId: string; items: StorefrontItemsInput },
): Promise<{ storefrontId: string; updated: number }> {
  const { locationId, productIds, published, condition } = input.items;
  const { id, data } = await storefrontForItems(db, input.workspaceId, locationId);
  const now = Date.now();
  const items = { ...((data.items as Record<string, unknown> | undefined) ?? {}) };
  for (const productId of productIds) {
    items[storefrontItemKey(productId, condition ?? undefined)] = { published, priceCents: null };
  }
  const next = { ...data, items, updatedAt: now, updatedByName: input.actorName };
  await refs(db).storefront(id).set(next);
  const parsed = parseStorefront(id, next);
  if (parsed && parsed.listingsBuiltAt !== null) {
    await rebuildListings(db, parsed, productIds, parsed.listingsBuiltAt);
  }
  return { storefrontId: id, updated: productIds.length };
}

/**
 * Entrega de la tienda de una ubicación (Fase 18.4, D-P10): recoger, envío y su costo. Sólo toca
 * `fulfillment`; si la tienda nunca se guardó, nace cerrada con la entrega puesta.
 */
export async function saveFulfillment(
  db: Firestore,
  input: Actor & { workspaceId: string; fulfillment: FulfillmentInput },
): Promise<{ storefrontId: string }> {
  const { locationId, pickup, delivery } = input.fulfillment;
  const { id, data } = await storefrontForItems(db, input.workspaceId, locationId);
  const now = Date.now();
  const fulfillment = {
    pickup,
    delivery: {
      ...delivery,
      feeCents: delivery.costMode === "separate" ? null : delivery.feeCents,
      freeOverCents: delivery.costMode === "free_over" ? delivery.freeOverCents : null,
    },
    updatedAt: now,
  };
  await refs(db)
    .storefront(id)
    .set({ ...data, fulfillment, updatedAt: now, updatedByName: input.actorName });
  return { storefrontId: id };
}

// ------------------------------------------------------------------------------ catálogo (Fase 23)

/** Marca, modelo y códigos de los productos de la vitrina (no viven en `publicListings`). */
export async function loadFeedProducts(
  db: Firestore,
  workspaceId: string,
  productIds: string[],
): Promise<Map<string, FeedProduct>> {
  const ids = [...new Set(productIds)];
  const products = new Map<string, FeedProduct>();
  const collection = refs(db).workspace(workspaceId).collection("products");
  for (let start = 0; start < ids.length; start += 300) {
    const chunk = ids.slice(start, start + 300);
    if (chunk.length === 0) continue;
    const snapshots = await Promise.all(chunk.map((id) => collection.doc(id).get()));
    for (const snapshot of snapshots) {
      const data = snapshot.data();
      if (!data) continue;
      products.set(snapshot.id, {
        brand: text(data.brand),
        model: text(data.model),
        barcodes: Array.isArray(data.barcodes)
          ? data.barcodes.filter((code): code is string => typeof code === "string")
          : [],
      });
    }
  }
  return products;
}

/**
 * Cuántos artículos de la tienda de una ubicación van al archivo de catálogo y cuántos se quedan
 * fuera por falta de precio o de foto (D-23.3), para la tarjeta de Ajustes → Tienda.
 */
export async function storefrontFeedSummary(
  db: Firestore,
  workspaceId: string,
  locationId: string,
): Promise<{ isOpen: boolean; included: number; noPrice: number; noImage: number }> {
  const id = storefrontId(workspaceId, locationId);
  const storefront = parseStorefront(id, (await refs(db).storefront(id).get()).data());
  if (!storefront?.isOpen) return { isOpen: false, included: 0, noPrice: 0, noImage: 0 };
  await refreshListings(db, storefront);
  return { isOpen: true, ...feedSummary(await loadListings(db, storefront)) };
}
