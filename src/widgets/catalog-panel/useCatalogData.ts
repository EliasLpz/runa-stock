"use client";

import { useMemo } from "react";
import { useProducts } from "@/entities/product";
import { usePricingMap } from "@/entities/product-pricing";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useSuppliers } from "@/entities/supplier";
import { useCatalogAccess } from "@/entities/team";

/** Catálogo con lo que el rol puede leer: proveedores y precios directos sólo si las reglas los
 * abren para la ubicación activa (si no, ni se piden). */
export function useCatalogData() {
  const workspaceId = useCurrentWorkspaceId();
  const access = useCatalogAccess();
  const { products, isLoading, error } = useProducts(workspaceId);
  const { suppliers } = useSuppliers(access.canSeeSuppliers ? workspaceId : null);
  const { pricing } = usePricingMap(access.canSeeDirectPrice ? workspaceId : null);

  const categories = useMemo(
    () =>
      [
        ...new Set(products.map((product) => product.category).filter((c): c is string => !!c)),
      ].sort((a, b) => a.localeCompare(b, "es")),
    [products],
  );
  const suppliersById = useMemo(
    () => Object.fromEntries(suppliers.map((supplier) => [supplier.id, supplier])),
    [suppliers],
  );

  return {
    workspaceId,
    access,
    products,
    isLoading,
    error,
    suppliers,
    suppliersById,
    pricing,
    categories,
  };
}
