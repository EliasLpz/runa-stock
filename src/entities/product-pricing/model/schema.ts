import { z } from "zod";
import { CONDITIONS, type Condition } from "@/entities/inventory/model/schema";

/**
 * Precio de venta directa (D-3.1): vive aparte del producto porque las reglas no ocultan campos.
 * Lo leen y escriben admin y ventas de la bodega principal. `productPricing/{productId}`.
 */
export const productPricingSchema = z.object({
  productId: z.string().min(1),
  directPriceCents: z.number().int().nonnegative().nullable(),
  updatedAt: z.number(),
  updatedBy: z.string(),
});
export type ProductPricing = z.infer<typeof productPricingSchema>;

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
