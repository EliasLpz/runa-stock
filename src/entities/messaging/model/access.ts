import { MAIN_LOCATION_ID, type LocationRole } from "@/entities/location";

/**
 * Quién cambia los textos de una ubicación (D-20.4): en la principal, su admin (el dueño lo es); en
 * un punto, sólo el admin de ese punto por acceso propio, nunca el dueño ni el admin de la
 * principal. Mismo criterio que los datos de pago (D-17.2) y el contacto en PDF (1.1.6).
 */
export function canEditMessages(input: {
  locationId: string;
  isOwner: boolean;
  role: LocationRole | null;
}): boolean {
  if (input.role !== "admin") return false;
  return input.locationId === MAIN_LOCATION_ID || !input.isOwner;
}
