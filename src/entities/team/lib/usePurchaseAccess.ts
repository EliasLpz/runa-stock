"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";

/**
 * Compras desde la ubicación activa (§9.2): el admin de la principal ve costos y maneja órdenes;
 * operaciones de la principal recibe y ve las órdenes sin costos. Espejo de `guardInventory` y de
 * `firestore.rules`.
 */
export function usePurchaseAccess() {
  const { locationId, role } = useActiveLocation();
  const atMain = locationId === MAIN_LOCATION_ID;
  return {
    canManage: atMain && role === "admin",
    canReceive: atMain && (role === "admin" || role === "operaciones"),
    seesCosts: atMain && role === "admin",
  };
}
