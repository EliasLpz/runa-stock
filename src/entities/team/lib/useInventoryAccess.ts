"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";

/**
 * Inventario global desde la ubicación activa (§9.2, D-5.1): toda la gente de la principal lo ve
 * (ventas sin costos); admin y operaciones lo mueven (reclasificar, reparar, dar de baja); sólo el
 * admin ve costos. Espejo de `guardInventory` y de `firestore.rules`.
 */
export function useInventoryAccess() {
  const { locationId, role } = useActiveLocation();
  const atMain = locationId === MAIN_LOCATION_ID;
  return {
    canView: atMain && role !== null,
    canMove: atMain && (role === "admin" || role === "operaciones"),
    seesCosts: atMain && role === "admin",
  };
}
