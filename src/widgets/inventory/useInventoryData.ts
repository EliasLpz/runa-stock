"use client";

import { useCallback, useMemo } from "react";
import { useBranches } from "@/entities/branch";
import {
  isTransitLocation,
  repairSupplierId,
  useLiveUnits,
  useStock,
  WRITTEN_OFF_LOCATION_ID,
} from "@/entities/inventory";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { useProducts, type Product } from "@/entities/product";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useSuppliers } from "@/entities/supplier";
import { useInventoryAccess } from "@/entities/team";

/**
 * Lo que lee el inventario global (D-5.1): catálogo, existencias de todas las ubicaciones,
 * unidades vivas, puntos y proveedores (para nombrar ubicaciones). Sólo la gente de la principal.
 */
export function useInventoryData() {
  const workspaceId = useCurrentWorkspaceId();
  const access = useInventoryAccess();
  const wid = access.canView ? workspaceId : null;
  const { products, isLoading: loadingProducts } = useProducts(wid);
  const { stock, isLoading: loadingStock, error } = useStock(wid, null);
  const { units, isLoading: loadingUnits } = useLiveUnits(wid);
  const { branches } = useBranches(wid);
  const { suppliers } = useSuppliers(wid);

  const productsById = useMemo(
    () =>
      Object.fromEntries(products.map((product) => [product.id, product])) as Record<
        string,
        Product | undefined
      >,
    [products],
  );
  const suppliersById = useMemo(
    () => Object.fromEntries(suppliers.map((supplier) => [supplier.id, supplier])),
    [suppliers],
  );
  const branchNames = useMemo(
    () => Object.fromEntries(branches.map((branch) => [branch.id, branch.name])),
    [branches],
  );
  const categories = useMemo(
    () =>
      [
        ...new Set(products.map((product) => product.category).filter((c): c is string => !!c)),
      ].sort((a, b) => a.localeCompare(b, "es")),
    [products],
  );

  const locationLabel = useCallback(
    (locationId: string) => {
      if (locationId === MAIN_LOCATION_ID) return "Bodega principal";
      if (locationId === WRITTEN_OFF_LOCATION_ID) return "Dada de baja";
      if (locationId === "sold") return "Vendida";
      if (isTransitLocation(locationId)) return "En camino a un punto";
      const supplierId = repairSupplierId(locationId);
      if (supplierId) return `Técnico · ${suppliersById[supplierId]?.name ?? "sin nombre"}`;
      return branchNames[locationId] ?? "Punto";
    },
    [branchNames, suppliersById],
  );

  return {
    workspaceId,
    access,
    products,
    productsById,
    stock,
    units,
    suppliers,
    suppliersById,
    branches,
    categories,
    locationLabel,
    isLoading: loadingProducts || loadingStock || loadingUnits,
    error,
  };
}

export type InventoryData = ReturnType<typeof useInventoryData>;
