"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";

/**
 * Ventas en la ubicación activa (§9.2): venden admin y ventas de esa ubicación; cancela el admin
 * (D-7.7). Espejo de `/api/sales` y de `firestore.rules`.
 */
export function useSaleAccess() {
  const { locationId, role, name } = useActiveLocation();
  const atMain = locationId === MAIN_LOCATION_ID;
  const canSell = locationId !== null && (role === "admin" || role === "ventas");
  return {
    locationId,
    locationName: atMain ? "Bodega principal" : (name ?? "Punto"),
    atMain,
    canSell,
    canCancel: canSell && role === "admin",
    /** El costo promedio sólo lo lee el admin de la principal (§9.2). */
    canSeeCost: atMain && role === "admin",
  };
}
