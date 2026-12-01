import { MAIN_LOCATION_ID, type LocationRole } from "@/entities/location";

/**
 * Quién toca los datos de pago (D-17.2, D-P3): en la principal, su admin (el dueño lo es); en un
 * punto, sólo el admin de ese punto por acceso propio, nunca el dueño ni el admin de la principal
 * (mismo criterio que el contacto en PDF, 1.1.6). Igual que la regla y que `/api/payment-details`.
 */
export function canEditPaymentDetails(input: {
  locationId: string;
  isOwner: boolean;
  role: LocationRole | null;
}): boolean {
  if (input.role !== "admin") return false;
  return input.locationId === MAIN_LOCATION_ID || !input.isOwner;
}

/** Los ve la gente que cobra en esa ubicación (admin y ventas), para dictarlos (D-17.3). */
export function canReadPaymentDetails(input: {
  locationId: string;
  isOwner: boolean;
  role: LocationRole | null;
}): boolean {
  if (input.role !== "admin" && input.role !== "ventas") return false;
  return input.locationId === MAIN_LOCATION_ID || !input.isOwner;
}
