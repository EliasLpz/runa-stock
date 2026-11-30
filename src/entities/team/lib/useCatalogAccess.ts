"use client";

import { useActiveLocation } from "@/entities/location";
import { canSeeCost, canSeeDirectPrice, canSeeModule, canWriteModule } from "../model/permissions";

/** Qué puede ver y hacer la cuenta en el catálogo, desde la ubicación activa (§9.2, D-3.1). */
export function useCatalogAccess() {
  const { locationId, role } = useActiveLocation();
  if (!locationId) {
    return {
      canEdit: false,
      canSeeSuppliers: false,
      canSeeDirectPrice: false,
      canSetDirectPrice: false,
      canSeeCost: false,
    };
  }
  const directPrice = canSeeDirectPrice(locationId, role);
  return {
    canEdit: canWriteModule("catalog", locationId, role),
    canSeeSuppliers: canSeeModule("suppliers", locationId, role),
    canSeeDirectPrice: directPrice,
    canSetDirectPrice: directPrice,
    canSeeCost: canSeeCost(locationId, role),
  };
}
