"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";

/**
 * ¿Puede leer el Directorio completo? Sólo el admin de la bodega principal, esté en la ubicación
 * que esté (sexta tanda: elegir del Directorio al dar de alta un cliente o un proveedor). Espejo de
 * `canReadPerson` y `canUpdatePerson` en `firestore.rules`: nadie más lee fichas ajenas a su papel.
 */
export function useDirectoryAccess() {
  const { options } = useActiveLocation();
  const mainRole = options.find((option) => option.locationId === MAIN_LOCATION_ID)?.role ?? null;
  return { canUseDirectory: mainRole === "admin" };
}
