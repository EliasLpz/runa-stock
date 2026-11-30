import { z } from "zod";

/**
 * Tienda por ubicación (§7, D-12.1 a D-12.6). `storefronts/{wid}__{locationId}` guarda la
 * configuración (la escribe `/api/storefront`); `publicListings/{wid}__{loc}__{productId}` es la
 * vitrina que arma el servidor (cantidad, foto, precio de vitrina y público; nunca costos ni precio
 * a punto). Las páginas públicas leen ambas con el Admin SDK (FIX-2018).
 */
export const PUBLISH_MODES = ["all", "selected"] as const;
export type PublishMode = (typeof PUBLISH_MODES)[number];

export const PUBLISH_MODE_LABELS: Record<PublishMode, string> = {
  all: "Todo lo que hay en existencia",
  selected: "Sólo lo que yo elija",
};

/**
 * Condiciones que una tienda puede ofrecer (lo que está en reparación nunca). Cada tienda elige las
 * suyas (Ajustes 5): hay puntos que venden piezas o merma; por defecto, buenas y con detalle.
 */
export const STOREFRONT_CONDITIONS = ["good", "detail", "repairable", "scrap", "parts"] as const;
export type StorefrontCondition = (typeof STOREFRONT_CONDITIONS)[number];
export const DEFAULT_STOREFRONT_CONDITIONS: StorefrontCondition[] = ["good", "detail"];

export const BRANCH_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function storefrontId(workspaceId: string, locationId: string): string {
  return `${workspaceId}__${locationId}`;
}

export function listingId(workspaceId: string, locationId: string, productId: string): string {
  return `${workspaceId}__${locationId}__${productId}`;
}

export const storefrontItemSchema = z.object({
  published: z.boolean(),
  /**
   * Ya no se usa (Ajustes 5): el precio de vitrina es el de la ubicación (el del punto en
   * Existencias, el directo en la principal). Se conserva para leer lo guardado antes.
   */
  priceCents: z.number().int().min(0).nullable().default(null),
});
export type StorefrontItem = z.infer<typeof storefrontItemSchema>;

export const storefrontSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  workspaceSlug: z.string(),
  locationId: z.string(),
  /** Sólo los puntos: `/{bodega}/p/{branchSlug}`. */
  branchSlug: z.string().nullable(),
  title: z.string(),
  isOpen: z.boolean(),
  whatsapp: z.string().nullable(),
  message: z.string().nullable(),
  publishMode: z.enum(PUBLISH_MODES),
  conditions: z.array(z.enum(STOREFRONT_CONDITIONS)).default(DEFAULT_STOREFRONT_CONDITIONS),
  items: z.record(z.string(), storefrontItemSchema).default({}),
  listingsBuiltAt: z.number().nullable(),
  updatedAt: z.number().nullable().optional(),
});
export type Storefront = z.infer<typeof storefrontSchema>;

export const listingSchema = z.object({
  id: z.string(),
  storefrontId: z.string(),
  productId: z.string(),
  name: z.string(),
  category: z.string().nullable(),
  image: z.string().nullable(),
  /** Piezas disponibles en la ubicación, de las condiciones que ofrece la tienda. */
  qty: z.number().int(),
  detailQty: z.number().int(),
  /** Desglose por condición (Ajustes 5): el público ve cuántas son con detalle, para piezas… */
  conditionQty: z.record(z.string(), z.number().int()).default({}),
  priceCents: z.number().int().nullable(),
  /** Público del catálogo: se muestra tachado si es mayor que el de vitrina. */
  publicPriceCents: z.number().int().nullable(),
  published: z.boolean(),
});
export type Listing = z.infer<typeof listingSchema>;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value ? value : null));

export const storefrontInputSchema = z.object({
  locationId: z.string().min(1).max(128),
  title: z.string().trim().min(1, "Ponle un nombre a la tienda").max(80),
  branchSlug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Mínimo 2 caracteres")
    .max(40, "Máximo 40 caracteres")
    .regex(BRANCH_SLUG_PATTERN, "Sólo minúsculas, números y guiones")
    .nullable()
    .default(null),
  isOpen: z.boolean(),
  whatsapp: optionalText(20),
  message: optionalText(500),
  publishMode: z.enum(PUBLISH_MODES),
  conditions: z
    .array(z.enum(STOREFRONT_CONDITIONS))
    .min(1, "Elige al menos una condición")
    .max(STOREFRONT_CONDITIONS.length)
    .default(DEFAULT_STOREFRONT_CONDITIONS),
});
export type StorefrontInput = z.infer<typeof storefrontInputSchema>;

/**
 * ¿Este producto sale en esta tienda? (séptima tanda: cada lugar en su pantalla). Lo marcado en
 * Existencias (un punto) o en Catálogo (la principal) manda; sin marcar, decide el modo de la
 * tienda ("todo" lo muestra, "elegir" no). En la principal, un producto que se apagó en el catálogo
 * antes de esta tanda (`onlineVisible: false`) sigue oculto hasta que se marque. Una tienda que
 * nunca se guardó vale como "todo".
 */
export function isPublishedIn(
  storefront: Pick<Storefront, "publishMode" | "items" | "locationId"> | null,
  productId: string,
  product: { onlineVisible?: unknown } | null | undefined,
  locationId: string = storefront?.locationId ?? "main",
): boolean {
  const item = storefront?.items[productId];
  if (item) return item.published;
  if (locationId === "main" && product?.onlineVisible === false) return false;
  return (storefront?.publishMode ?? "all") === "all";
}

export const storefrontItemsInputSchema = z.object({
  locationId: z.string().min(1).max(128),
  productIds: z.array(z.string().min(1).max(128)).min(1).max(500),
  published: z.boolean(),
});
export type StorefrontItemsInput = z.infer<typeof storefrontItemsInputSchema>;

/** Si un producto sale en la vitrina: con existencia y, en modo "elegir", marcado. */
export function isListed(listing: Pick<Listing, "qty" | "published">): boolean {
  return listing.published && listing.qty > 0;
}

/** Precio público tachado sólo si es mayor que el de vitrina. */
export function struckPrice(listing: Pick<Listing, "priceCents" | "publicPriceCents">) {
  return listing.priceCents !== null &&
    listing.publicPriceCents !== null &&
    listing.publicPriceCents > listing.priceCents
    ? listing.publicPriceCents
    : null;
}

/** Cómo se le dice al público cada condición que no es "bueno" (Ajustes 5). */
const PUBLIC_CONDITION_TEXT: Record<Exclude<StorefrontCondition, "good">, string> = {
  detail: "con detalle",
  repairable: "para reparar",
  scrap: "como merma",
  parts: "para piezas",
};

/** Desglose para el público: "2 con detalle", "1 para piezas"… (lo bueno no se aclara). */
export function conditionBreakdown(
  listing: Pick<Listing, "conditionQty" | "detailQty">,
): Array<{ qty: number; text: string }> {
  const byCondition =
    Object.keys(listing.conditionQty).length > 0
      ? listing.conditionQty
      : { detail: listing.detailQty };
  return STOREFRONT_CONDITIONS.flatMap((condition) => {
    if (condition === "good") return [];
    const qty = byCondition[condition] ?? 0;
    return qty > 0 ? [{ qty, text: PUBLIC_CONDITION_TEXT[condition] }] : [];
  });
}
