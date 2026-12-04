import {
  publicConditionLabel,
  storefrontItemKey,
  struckPrice,
  type Listing,
  type StorefrontCondition,
} from "./schema";

/**
 * Archivo de catálogo para Meta y Google (Fase 23, D-23.2 a D-23.5). RSS 2.0 con los campos `g:`
 * de Google Merchant Center, que Commerce Manager de Meta también lee. Sin I/O: quien llama pasa la
 * vitrina de la tienda y los datos de cada producto.
 */

/** Lo que el archivo necesita de cada producto (marca, modelo y códigos no viven en la vitrina). */
export type FeedProduct = {
  brand: string | null;
  model: string | null;
  barcodes: string[];
};

export type FeedListing = Pick<
  Listing,
  | "productId"
  | "condition"
  | "name"
  | "category"
  | "image"
  | "qty"
  | "priceCents"
  | "publicPriceCents"
>;

export type FeedStore = {
  /** Nombre de la tienda (título del canal). */
  title: string;
  /** Nombre del negocio: la marca de lo que no tiene marca propia. */
  businessName: string;
  /** Dirección pública de la tienda en el dominio propio (`https://cdr.com/tienda`). */
  storeUrl: string;
};

export type FeedSkip = "no_price" | "no_image";

/** Param de la tienda que abre la ficha de un producto (D-23.6). */
export const PRODUCT_QUERY_PARAM = "producto";

/** ¿Es un GTIN real (8, 12, 13 o 14 dígitos con dígito verificador) y no un código interno? */
export function isValidGtin(code: string): boolean {
  const digits = code.trim();
  if (!/^\d+$/.test(digits) || ![8, 12, 13, 14].includes(digits.length)) return false;
  // Los de circulación restringida (uso interno de la tienda, peso variable) no son GTIN.
  const gtin13 = digits.padStart(14, "0").slice(1);
  if (gtin13.startsWith("02") || gtin13.startsWith("2") || /^0+$/.test(digits)) return false;
  const body = digits.slice(0, -1);
  let sum = 0;
  for (let index = 0; index < body.length; index += 1) {
    const digit = Number(body[body.length - 1 - index]);
    sum += index % 2 === 0 ? digit * 3 : digit;
  }
  return (10 - (sum % 10)) % 10 === Number(digits.slice(-1));
}

/**
 * Calidad de Runa → `condition` de Meta y Google (D-23.5, corregida en la Fase 26): sólo Nuevo sale
 * como `new`. "Bueno" es usado en buen estado; declararlo nuevo es dato engañoso para Google.
 */
export function feedCondition(condition: StorefrontCondition): "new" | "used" {
  return condition === "new" ? "new" : "used";
}

export function feedItemId(productId: string, condition: StorefrontCondition): string {
  return `${productId}-${condition}`;
}

/** Enlace de la tienda abierta en la ficha de ese producto y calidad. */
export function productUrl(storeUrl: string, productId: string, condition: StorefrontCondition) {
  const url = new URL(storeUrl);
  url.searchParams.set(PRODUCT_QUERY_PARAM, storefrontItemKey(productId, condition));
  return url.toString();
}

/** `?producto=abc__detail` → producto y calidad, o `null`. */
export function parseProductParam(
  value: string | null | undefined,
): { productId: string; condition: StorefrontCondition | null } | null {
  if (!value) return null;
  const [productId, condition] = value.split("__");
  if (!productId) return null;
  return { productId, condition: (condition as StorefrontCondition | undefined) ?? null };
}

const money = (cents: number) => `${(cents / 100).toFixed(2)} MXN`;

function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const clip = (value: string, max: number) => (value.length > max ? value.slice(0, max) : value);

/** Por qué un artículo de la vitrina no va al archivo, o `null` si sí va. */
export function feedSkipReason(listing: FeedListing): FeedSkip | null {
  if (listing.priceCents === null || listing.priceCents <= 0) return "no_price";
  if (!listing.image) return "no_image";
  return null;
}

export type FeedItem = {
  id: string;
  title: string;
  description: string;
  link: string;
  imageLink: string;
  condition: "new" | "used";
  priceCents: number;
  salePriceCents: number | null;
  brand: string;
  gtin: string | null;
  mpn: string | null;
  identifierExists: boolean;
  productType: string | null;
};

/** Un artículo de la vitrina → un renglón del archivo (D-23.4). `null` si no puede ir. */
export function feedItem(
  store: FeedStore,
  listing: FeedListing,
  product: FeedProduct | undefined,
): FeedItem | null {
  if (feedSkipReason(listing) !== null) return null;
  const quality = publicConditionLabel(listing.condition);
  const struck = struckPrice(listing);
  const brand = product?.brand?.trim() || null;
  const model = product?.model?.trim() || null;
  const gtin = product?.barcodes.find(isValidGtin) ?? null;
  const title = quality ? `${listing.name} · ${quality}` : listing.name;
  const description = [
    listing.name,
    brand && `Marca: ${brand}`,
    model && `Modelo: ${model}`,
    listing.category && `Categoría: ${listing.category}`,
    `Estado: ${quality ?? "Buen estado"}`,
    `Disponible en ${store.title}`,
  ]
    .filter(Boolean)
    .join(". ");
  return {
    id: feedItemId(listing.productId, listing.condition),
    title: clip(title, 150),
    description: clip(`${description}.`, 5000),
    link: productUrl(store.storeUrl, listing.productId, listing.condition),
    imageLink: listing.image!,
    condition: feedCondition(listing.condition),
    priceCents: struck ?? listing.priceCents!,
    salePriceCents: struck !== null ? listing.priceCents : null,
    brand: clip(brand ?? store.businessName, 70),
    gtin,
    mpn: model ? clip(model, 70) : null,
    identifierExists: gtin !== null || brand !== null,
    productType: listing.category,
  };
}

/** Cuántos artículos quedan fuera y por qué (para la tarjeta de Ajustes). */
export function feedSummary(listings: FeedListing[]) {
  const summary = { included: 0, noPrice: 0, noImage: 0 };
  for (const listing of listings) {
    const reason = feedSkipReason(listing);
    if (reason === "no_price") summary.noPrice += 1;
    else if (reason === "no_image") summary.noImage += 1;
    else summary.included += 1;
  }
  return summary;
}

/** El archivo completo. */
export function catalogFeedXml(
  store: FeedStore,
  listings: FeedListing[],
  products: Map<string, FeedProduct>,
): string {
  const items = listings
    .map((listing) => feedItem(store, listing, products.get(listing.productId)))
    .filter((item): item is FeedItem => item !== null);
  const tag = (name: string, value: string | null) =>
    value === null ? "" : `\n      <${name}>${escapeXml(value)}</${name}>`;
  const body = items
    .map(
      (item) =>
        `\n    <item>${tag("g:id", item.id)}${tag("g:title", item.title)}${tag(
          "g:description",
          item.description,
        )}${tag("g:link", item.link)}${tag("g:image_link", item.imageLink)}${tag(
          "g:availability",
          "in stock",
        )}${tag("g:condition", item.condition)}${tag("g:price", money(item.priceCents))}${tag(
          "g:sale_price",
          item.salePriceCents === null ? null : money(item.salePriceCents),
        )}${tag("g:brand", item.brand)}${tag("g:gtin", item.gtin)}${tag("g:mpn", item.mpn)}${tag(
          "g:identifier_exists",
          item.identifierExists ? null : "no",
        )}${tag("g:product_type", item.productType)}\n    </item>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${escapeXml(store.title)}</title>
    <link>${escapeXml(store.storeUrl)}</link>
    <description>${escapeXml(`Catálogo de ${store.businessName}`)}</description>${body}
  </channel>
</rss>
`;
}
