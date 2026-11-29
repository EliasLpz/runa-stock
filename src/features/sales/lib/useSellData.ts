"use client";

import { useCustomers } from "@/entities/customer";
import { useStock, useUnitsAt } from "@/entities/inventory";
import { productDisplayName, useProducts } from "@/entities/product";
import { usePricingMap } from "@/entities/product-pricing";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useSaleAccess } from "@/entities/team";
import { useTransfers } from "@/entities/transfer";
import type { SellableProduct, SellContext } from "../model/cart";

/**
 * Lo que necesita vender en la ubicación activa: catálogo, existencias y series de ahí, clientes
 * de ahí y precios. En la principal la referencia es el precio directo; en un punto, el precio a
 * punto de su última asignación recibida (D-7.2). Se sugiere el público si lo hay.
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
    const branchPrices: Record<string, number> = {};
    for (const transfer of [...transfers].sort(
      (a, b) => (a.sentAt ?? a.createdAt) - (b.sentAt ?? b.createdAt),
    )) {
      if (transfer.status !== "received" && transfer.status !== "returned") continue;
      for (const line of transfer.lines) branchPrices[line.productId] = line.branchPriceCents;
    }
    return {
      productsById,
      stock: stock.filter((row) => row.qty > 0 && row.condition !== "in_repair"),
      units: units.filter((unit) => unit.status === "in_stock"),
      price: (productId) => {
        const publicCents = productsById[productId]?.publicPriceCents ?? null;
        if (atMain) {
          const direct = pricing[productId]?.directPriceCents ?? null;
          return { suggestedCents: direct ?? publicCents, refCents: direct };
        }
        const branch = branchPrices[productId] ?? null;
        return { suggestedCents: publicCents ?? branch, refCents: branch };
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
