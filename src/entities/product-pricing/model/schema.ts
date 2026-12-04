import { z } from "zod";
import { CONDITIONS, type Condition } from "@/entities/inventory/model/schema";

/**
 * Precios privados de la bodega principal (D-3.1; Fase 27): viven aparte del producto porque las
 * reglas no ocultan campos. Los leen y escriben admin y ventas de la principal.
 * `productPricing/{productId}`.
 *
 * - `directPriceCents` es el **precio preferente** (antes "venta directa"; el campo conserva su
 *   nombre, sin migración): el de los clientes marcados como preferentes y el de base al asignar a
 *   un punto.
 * - `wholesalePriceCents` + `wholesaleMinQty`: **precio de mayoreo** desde N piezas (D-27.1). Van
 *   juntos: los dos o ninguno.
 */
export const productPricingSchema = z.object({
  productId: z.string().min(1),
  directPriceCents: z.number().int().nonnegative().nullable(),
  wholesalePriceCents: z.number().int().nonnegative().nullable().default(null),
  wholesaleMinQty: z.number().int().min(2).nullable().default(null),
  updatedAt: z.number(),
  updatedBy: z.string(),
});
export type ProductPricing = z.infer<typeof productPricingSchema>;

/** Desde cuántas piezas puede empezar el mayoreo (1 sería el precio de siempre). */
export const MIN_WHOLESALE_QTY = 2;
export const MAX_WHOLESALE_QTY = 100_000;

/** Lo que se captura y se guarda de los precios privados de un producto. */
export type PriceTiers = {
  /** Precio preferente (el campo de siempre `directPriceCents`). */
  preferredCents: number | null;
  wholesaleCents: number | null;
  wholesaleMinQty: number | null;
};

export const EMPTY_PRICE_TIERS: PriceTiers = {
  preferredCents: null,
  wholesaleCents: null,
  wholesaleMinQty: null,
};

export function priceTiersOf(pricing: ProductPricing | null | undefined): PriceTiers {
  if (!pricing) return EMPTY_PRICE_TIERS;
  const wholesale =
    pricing.wholesalePriceCents !== null && pricing.wholesaleMinQty !== null
      ? { wholesaleCents: pricing.wholesalePriceCents, wholesaleMinQty: pricing.wholesaleMinQty }
      : { wholesaleCents: null, wholesaleMinQty: null };
  return { preferredCents: pricing.directPriceCents, ...wholesale };
}

export function sameTiers(a: PriceTiers, b: PriceTiers): boolean {
  return (
    a.preferredCents === b.preferredCents &&
    a.wholesaleCents === b.wholesaleCents &&
    a.wholesaleMinQty === b.wholesaleMinQty
  );
}

/** Qué precio se sugirió: el de siempre, el preferente del cliente o el de mayoreo. */
export type PriceTier = "base" | "preferred" | "wholesale";

/**
 * Precio sugerido en la principal (D-27.3): el de siempre (`baseCents`); si el cliente es
 * preferente, su precio; si se llevan las piezas del mayoreo, ese. Si aplican varios, el más bajo
 * (nadie paga más por llevar más o por ser preferente). Empate: se queda el de siempre.
 */
export function tieredPrice(
  baseCents: number | null,
  tiers: PriceTiers,
  options: { qty?: number; preferred?: boolean },
): { cents: number | null; tier: PriceTier } {
  let best: { cents: number | null; tier: PriceTier } = { cents: baseCents, tier: "base" };
  const offer = (cents: number | null, tier: PriceTier) => {
    if (cents === null) return;
    if (best.cents === null || cents < best.cents) best = { cents, tier };
  };
  if (options.preferred) offer(tiers.preferredCents, "preferred");
  if (
    tiers.wholesaleMinQty !== null &&
    options.qty !== undefined &&
    options.qty >= tiers.wholesaleMinQty
  ) {
    offer(tiers.wholesaleCents, "wholesale");
  }
  return best;
}

/** El piso que puso la bodega (el más bajo de preferente y mayoreo): abajo de él, se avisa. */
export function tiersFloor(tiers: PriceTiers): number | null {
  const values = [tiers.preferredCents, tiers.wholesaleCents].filter(
    (value): value is number => value !== null,
  );
  return values.length > 0 ? Math.min(...values) : null;
}

/**
 * Costo promedio ponderado (WAC) del producto, en centavos. Lo escribe sólo el servidor al recibir
 * (Fase 4) y lo lee sólo el admin de la bodega principal: "ventas ve el inventario sin costos"
 * (§9.2). `productCosts/{productId}`.
 */
export const productCostSchema = z.object({
  productId: z.string().min(1),
  avgCostCents: z.number().int().nonnegative().nullable(),
  updatedAt: z.number().nullable().optional(),
});
export type ProductCost = z.infer<typeof productCostSchema>;

/**
 * Precio de venta de un punto (Ajustes 5): cada punto fija una vez su precio por producto en
 * Existencias y su venta y su tienda lo usan por defecto. Sin precio, el público del catálogo.
 * Desde la sexta tanda de ajustes el precio es por **condición**: una pieza con detalle o para
 * piezas no se vende al precio de la buena. La buena conserva su id de siempre
 * (`locationPrices/{locationId}__{productId}`, sin migración) y las demás llevan la condición
 * (`…__{productId}__{condition}`). Lo escriben admin y ventas de ese punto.
 */
export const locationPriceSchema = z.object({
  locationId: z.string().min(1),
  productId: z.string().min(1),
  condition: z.enum(CONDITIONS).default("good"),
  priceCents: z.number().int().nonnegative(),
  updatedAt: z.number(),
  updatedByName: z.string().nullable().optional(),
});
export type LocationPrice = z.infer<typeof locationPriceSchema>;

export const MAX_LOCATION_PRICE_CENTS = 100_000_000;

/** Llave del mapa de precios del punto: el producto solo para la buena, con condición para el resto. */
export function locationPriceKey(productId: string, condition: Condition = "good"): string {
  return condition === "good" ? productId : `${productId}__${condition}`;
}

/** Precio propio del punto para esa condición, o `null` si no fijó ninguno. */
export function locationPriceFor(
  prices: Record<string, number>,
  productId: string,
  condition: Condition = "good",
): number | null {
  return prices[locationPriceKey(productId, condition)] ?? null;
}

export function locationPriceId(
  locationId: string,
  productId: string,
  condition: Condition = "good",
): string {
  return `${locationId}__${locationPriceKey(productId, condition)}`;
}
