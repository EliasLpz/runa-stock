import { z } from "zod";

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
