"use client";

import { useCustomers } from "@/entities/customer";
import { useStock, useUnitsAt } from "@/entities/inventory";
import { productDisplayName, useProducts } from "@/entities/product";
import {
  locationPriceFor,
  useLocationPrices,
  usePricingMap,
  useProductCostMap,
} from "@/entities/product-pricing";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useSaleAccess } from "@/entities/team";
import { lastReceivedPrices, receivedPriceFor, useTransfers } from "@/entities/transfer";
import type { SellableProduct, SellContext } from "../model/cart";

/**
 * Lo que necesita vender en la ubicación activa: catálogo, existencias y series de ahí, clientes
 * de ahí y precios. En la principal se sugiere su precio de Existencias por calidad (Ajustes 9) o
 * el directo, y la ganancia sale contra el costo promedio (sólo su admin lo ve). En un punto se sugiere su precio (Existencias, Ajustes 5) o el
 * público, y la ganancia sale contra lo que pagó en su última asignación recibida (D-7.2).
 */
export function useSellData(enabled: boolean) {
  const workspaceId = useCurrentWorkspaceId();
  const access = useSaleAccess();
  const on = enabled && access.canSell && access.locationId !== null;
  const wid = on ? workspaceId : null;
  const loc = access.locationId ?? "main";
  const { products, isLoading: loadingProducts } = useProducts(wid);
  const { stock, isLoading: loadingStock } = useStock(wid, loc);
  const { units } = useUnitsAt(wid, loc);
  const { customers } = useCustomers(wid, on ? { locationId: loc } : null);
  const { pricing } = usePricingMap(on && access.atMain ? workspaceId : null);
  const { transfers } = useTransfers(on && !access.atMain ? workspaceId : null, loc);
  // Precio por calidad de la ubicación (Existencias); la principal también desde Ajustes 9.
  const { prices } = useLocationPrices(wid, loc);
  const { costs } = useProductCostMap(on && access.canSeeCost ? workspaceId : null);

  const atMain = access.atMain;
  const context: SellContext = (() => {
    const productsById: Record<string, SellableProduct | undefined> = {};
    for (const product of products) {
      if (product.archivedAt) continue;
      productsById[product.id] = {
        id: product.id,
        name: productDisplayName(product),
        serialized: product.serialized,
        barcodes: product.barcodes,
        publicPriceCents: product.publicPriceCents,
      };
    }
    // Último precio a punto por producto (asignaciones recibidas, la más reciente gana).
    const branchPrices = lastReceivedPrices(transfers);
    return {
      productsById,
      stock: stock.filter((row) => row.qty > 0 && row.condition !== "in_repair"),
      units: units.filter((unit) => unit.status === "in_stock"),
      price: (productId, condition = "good") => {
        const publicCents = productsById[productId]?.publicPriceCents ?? null;
        if (atMain) {
          const direct = pricing[productId]?.directPriceCents ?? null;
          return {
            // Su precio en Existencias (de esa calidad, o el de la buena); si no, el directo.
            suggestedCents:
              locationPriceFor(prices, productId, condition) ??
              locationPriceFor(prices, productId) ??
              direct ??
              publicCents,
            refCents: direct,
            costCents: costs[productId] ?? null,
          };
        }
        // Cada condición tiene su precio en el punto; sin el suyo, el de la buena y luego el
        // público (el vendedor lo ajusta: "avisa y no bloquea").
        const branch = receivedPriceFor(branchPrices, productId, condition);
        return {
          suggestedCents:
            locationPriceFor(prices, productId, condition) ??
            locationPriceFor(prices, productId) ??
            publicCents ??
            branch,
          refCents: branch,
          costCents: branch,
        };
      },
    };
  })();

  return {
    workspaceId,
    access,
    context,
    customers: customers.filter((customer) => !customer.archivedAt),
    isLoading: loadingStock || loadingProducts,
  };
}

export type SellData = ReturnType<typeof useSellData>;
