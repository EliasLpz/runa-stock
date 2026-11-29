"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";

/**
 * Asignaciones desde la ubicación activa (§9.2): admin y ventas de la principal asignan; toda la
 * principal las ve; sólo en el punto, admin y operaciones reciben, rechazan y devuelven y todos ven las suyas.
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
    /** Sólo en el punto, admin u operaciones: la principal no da por recibido lo que manda. */
    canReceive: !atMain && (role === "admin" || role === "operaciones"),
    canReturn: !atMain && (role === "admin" || role === "operaciones"),
  };
}
