import { z } from "zod";
import { DEFAULT_FULFILLMENT, fulfillmentSchema } from "./fulfillment";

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
 * suyas (Ajustes 5): hay puntos que venden piezas o merma; por defecto, buenas y con detalle. Nuevo
 * (Fase 26, D-26.4) siempre se ofrece: no se elige en la tienda, se apaga por producto en
 * Existencias como cualquier artículo.
 */
export const STOREFRONT_CONDITIONS = [
  "new",
  "good",
  "detail",
  "repairable",
  "scrap",
  "parts",
] as const;
export type StorefrontCondition = (typeof STOREFRONT_CONDITIONS)[number];
export const DEFAULT_STOREFRONT_CONDITIONS: StorefrontCondition[] = ["good", "detail"];
/** Las que se eligen en la configuración de la tienda (Nuevo va siempre, D-26.4). */
export const SELECTABLE_STOREFRONT_CONDITIONS = STOREFRONT_CONDITIONS.filter(
  (condition) => condition !== "new",
);

/**
 * 2 = un artículo por producto y calidad (Ajustes 9); 1 = uno por producto. 3 = con Nuevo (Fase
 * 26): las vitrinas de antes se rehacen solas para que su precio público tachado salga en lo nuevo.
 * 4 = la principal vende al público, no al preferente (Fase 27): se rehacen con el precio nuevo.
 */
export const LISTINGS_VERSION = 4;

export const BRANCH_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Rutas que el dominio propio ya usa (`src/proxy.ts`): la ruta de la tienda no puede ser una de
 * ellas o taparía el login, las tiendas de los puntos o el seguimiento de pedidos.
 */
export const RESERVED_DOMAIN_PATHS: readonly string[] = [
  "login",
  "acceso",
  "p",
  "pedido",
  "api",
  "admin",
  "legal",
  "guia",
  "reset-password",
  "baja",
];

/** `/tienda`, ` Tienda/ ` → `tienda`; vacío → `null`. No valida: eso lo hace el esquema. */
export function normalizeDomainPath(value: string): string | null {
  const path = value
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, "")
    .replace(/\s+/g, "-");
  return path || null;
}

export function storefrontId(workspaceId: string, locationId: string): string {
  return `${workspaceId}__${locationId}`;
}

/**
 * Id de la vitrina. Desde Ajustes 9 hay una por producto **y calidad** (un mouse bueno y uno para
 * piezas son dos artículos); sin condición es el id de antes, por producto, que se borra al
 * rehacer.
 */
export function listingId(
  workspaceId: string,
  locationId: string,
  productId: string,
  condition?: StorefrontCondition,
): string {
  const base = `${workspaceId}__${locationId}__${productId}`;
  return condition ? `${base}__${condition}` : base;
}

/**
 * Llave de `items` (lo marcado "en línea"): por producto y calidad (Ajustes 9). La de sólo producto
 * es la de antes y vale para todas sus calidades mientras no se marque una en particular.
 */
export function storefrontItemKey(productId: string, condition?: StorefrontCondition): string {
  return condition ? `${productId}__${condition}` : productId;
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
  /**
   * Sólo la principal: ruta de la tienda en el dominio propio (`tienda` → `cdr.com/tienda`). Con
   * ella, la raíz del dominio es el login de la bodega; sin ella, la raíz es la tienda mientras
   * esté abierta (y el login si está cerrada).
   */
  domainPath: z.string().nullable().default(null),
  whatsapp: z.string().nullable(),
  message: z.string().nullable(),
  publishMode: z.enum(PUBLISH_MODES),
  conditions: z.array(z.enum(STOREFRONT_CONDITIONS)).default(DEFAULT_STOREFRONT_CONDITIONS),
  items: z.record(z.string(), storefrontItemSchema).default({}),
  listingsBuiltAt: z.number().nullable(),
  /** Forma de la vitrina armada (`LISTINGS_VERSION`); una de antes se rehace entera al abrir. */
  listingsVersion: z.number().int().default(1),
  /** Entrega (Fase 18.4): la escribe `/api/storefront/fulfillment`; sin ella, sólo recoger. */
  fulfillment: fulfillmentSchema.default(DEFAULT_FULFILLMENT).catch(DEFAULT_FULFILLMENT),
  updatedAt: z.number().nullable().optional(),
});
export type Storefront = z.infer<typeof storefrontSchema>;

export const listingSchema = z.object({
  id: z.string(),
  storefrontId: z.string(),
  productId: z.string(),
  /** La calidad de este artículo (Ajustes 9: uno por calidad). */
  condition: z.enum(STOREFRONT_CONDITIONS).default("good"),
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
  domainPath: z
    .string()
    .trim()
    .toLowerCase()
    .max(40, "Máximo 40 caracteres")
    .regex(BRANCH_SLUG_PATTERN, "Sólo minúsculas, números y guiones")
    .refine((value) => !RESERVED_DOMAIN_PATHS.includes(value), "Esa ruta ya la usa el sistema")
    .nullable()
    .default(null),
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
 * ¿Este producto, en esta calidad, sale en esta tienda? Se marca en Existencias de cada lugar
 * (Ajustes 9: la principal también; el catálogo es sólo el diccionario). Manda lo marcado para esa
 * calidad; sin eso, lo marcado para el producto entero (como se guardaba antes); sin nada, el modo
 * de la tienda ("todo" lo muestra, "elegir" no). En la principal, un producto que se apagó en el
 * catálogo antes de la séptima tanda (`onlineVisible: false`) sigue oculto hasta que se marque. Una
 * tienda que nunca se guardó vale como "todo".
 */
export function isPublishedIn(
  storefront: Pick<Storefront, "publishMode" | "items" | "locationId"> | null,
  productId: string,
  product: { onlineVisible?: unknown } | null | undefined,
  locationId: string = storefront?.locationId ?? "main",
  condition?: StorefrontCondition,
): boolean {
  const own = condition ? storefront?.items[storefrontItemKey(productId, condition)] : undefined;
  if (own) return own.published;
  const item = storefront?.items[productId];
  if (item) return item.published;
  if (locationId === "main" && product?.onlineVisible === false) return false;
  return (storefront?.publishMode ?? "all") === "all";
}

/**
 * ¿Sale este artículo (producto y calidad) en la vitrina? (Ajustes 9.) Lo prendido para esa calidad
 * en Existencias sale aunque la tienda no la ofrezca por defecto: el interruptor dice lo que pasa.
 * Sin marca para esa calidad, cuentan las calidades que ofrece la tienda y luego `isPublishedIn`.
 */
export function isOfferedIn(
  storefront: Pick<Storefront, "publishMode" | "items" | "locationId" | "conditions"> | null,
  productId: string,
  product: { onlineVisible?: unknown } | null | undefined,
  locationId: string,
  condition: StorefrontCondition,
): boolean {
  const own = storefront?.items[storefrontItemKey(productId, condition)];
  if (own) return own.published;
  const offered = storefront?.conditions ?? DEFAULT_STOREFRONT_CONDITIONS;
  return (
    (condition === "new" || offered.includes(condition)) &&
    isPublishedIn(storefront, productId, product, locationId)
  );
}

export const storefrontItemsInputSchema = z.object({
  locationId: z.string().min(1).max(128),
  productIds: z.array(z.string().min(1).max(128)).min(1).max(500),
  /** La calidad que se prende o apaga (Ajustes 9); sin ella, el producto entero. */
  condition: z.enum(STOREFRONT_CONDITIONS).nullable().default(null),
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

/** Cómo se le dice al público cada condición que no es "bueno" (Ajustes 5; Nuevo, Fase 26). */
const PUBLIC_CONDITION_TEXT: Record<Exclude<StorefrontCondition, "good">, string> = {
  new: "nuevo",
  detail: "con detalle",
  repairable: "para reparar",
  scrap: "como merma",
  parts: "para piezas",
};

/** "Nuevo", "Para piezas", "Con detalle"…: la calidad de un artículo de la vitrina; la buena no
 * se dice en el nombre (en la tarjeta sale como "Buen estado"). */
export function publicConditionLabel(condition: StorefrontCondition): string | null {
  if (condition === "good") return null;
  const text = PUBLIC_CONDITION_TEXT[condition];
  return text.charAt(0).toUpperCase() + text.slice(1);
}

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
