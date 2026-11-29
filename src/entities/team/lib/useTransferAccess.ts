"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";

/**
 * Asignaciones desde la ubicación activa (§9.2): admin y ventas de la principal asignan; toda la
 * principal las ve; en un punto, admin y operaciones reciben y devuelven y todos ven las suyas.
 * Espejo de `/api/transfers` y de `firestore.rules`.
 */
export function useTransferAccess() {
  const { locationId, role } = useActiveLocation();
  const atMain = locationId === MAIN_LOCATION_ID;
  return {
    locationId,
    atMain,
    canAssign: atMain && (role === "admin" || role === "ventas"),
    canViewAll: atMain && role !== null,
    /** En el punto, admin u operaciones; desde la principal sólo el admin (por si el punto no puede). */
    canReceive: atMain ? role === "admin" : role === "admin" || role === "operaciones",
    canReturn: atMain
      ? role === "admin" || role === "ventas"
      : role === "admin" || role === "operaciones",
  };
}
