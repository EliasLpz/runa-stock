"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";

/**
 * Cuenta corriente y reportes desde la ubicación activa (§9.2, D-9.3): en la principal el admin
 * escribe (pagos y ajustes) y ve todo con costos; ventas lee cuentas y reportes sin costos. En un
 * punto, sólo su admin ve su cuenta y sus reportes. Espejo de `/api/ledger` y `firestore.rules`.
 */
export function useLedgerAccess() {
  const { locationId, role, name } = useActiveLocation();
  const atMain = locationId === MAIN_LOCATION_ID;
  const mainReader = atMain && (role === "admin" || role === "ventas");
  const branchAdmin = !atMain && locationId !== null && role === "admin";
  return {
    locationId,
    locationName: atMain ? "Bodega principal" : (name ?? "Punto"),
    atMain,
    /** Todas las cuentas (principal). */
    canViewAll: mainReader,
    /** Sólo la cuenta del punto activo. */
    ownBranchId: branchAdmin ? locationId : null,
    canWrite: atMain && role === "admin",
    seesCosts: atMain && role === "admin",
  };
}
