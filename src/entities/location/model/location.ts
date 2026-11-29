/**
 * Ubicación (D-2.1): la bodega principal (`main`) o un punto (`{branchId}`). Casi todo dato
 * operativo lleva `locationId`, y el acceso se da por ubicación (`members.access`).
 */
export const MAIN_LOCATION_ID = "main";
export type LocationId = string;
export type LocationKind = "main" | "branch";

export function locationKind(locationId: LocationId): LocationKind {
  return locationId === MAIN_LOCATION_ID ? "main" : "branch";
}

export const LOCATION_ROLES = ["admin", "ventas", "operaciones"] as const;
export type LocationRole = (typeof LOCATION_ROLES)[number];

export const LOCATION_ROLE_LABELS: Record<LocationRole, string> = {
  admin: "Admin",
  ventas: "Ventas",
  operaciones: "Operaciones",
};

export const LOCATION_ROLE_DESCRIPTIONS: Record<LocationKind, Record<LocationRole, string>> = {
  main: {
    admin: "Todo en la bodega: compras y costos, asignaciones, pagos, equipo y ajustes.",
    ventas: "Vende, cotiza y asigna a puntos. Ve el inventario sin costos.",
    operaciones: "Recibe y clasifica mercancía. Ve las órdenes de compra sin costos.",
  },
  branch: {
    admin: "Todo en su punto: ventas, inventario, su cuenta, su tienda y su equipo.",
    ventas: "Vende y cotiza en el punto.",
    operaciones: "Recibe mercancía en el punto y pide resurtido.",
  },
};

/** Mapa ubicación → rol tal como vive en `members/{uid}.access`. */
export type LocationAccess = Record<LocationId, LocationRole>;
