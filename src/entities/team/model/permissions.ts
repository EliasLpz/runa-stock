import {
  locationKind,
  type LocationId,
  type LocationKind,
  type LocationRole,
} from "@/entities/location";

export type ModuleAccess = "none" | "read" | "write";

/**
 * Módulos del panel. Cada fase que abre un módulo lo usa aquí y en `firestore.rules` (o su ruta
 * `/api`): esta matriz decide qué se VE; la seguridad la deciden las reglas y el servidor.
 */
export const APP_MODULES = [
  "dashboard",
  "catalog",
  "suppliers",
  "customers",
  "inventoryGlobal",
  "repairs",
  "purchaseOrders",
  "assignments",
  "locationInventory",
  "sales",
  "quotations",
  "tickets",
  "ledger",
  "payments",
  "reports",
  "requests",
  "team",
  "branches",
  "settings",
  "storefront",
] as const;
export type AppModule = (typeof APP_MODULES)[number];

type Row = Record<LocationKind, Record<LocationRole, ModuleAccess>>;

function row(
  main: [ModuleAccess, ModuleAccess, ModuleAccess],
  branch: [ModuleAccess, ModuleAccess, ModuleAccess],
): Row {
  return {
    main: { admin: main[0], ventas: main[1], operaciones: main[2] },
    branch: { admin: branch[0], ventas: branch[1], operaciones: branch[2] },
  };
}

/**
 * Matriz del plan §9.2: módulo × tipo de ubicación × rol. Columnas en orden admin, ventas,
 * operaciones. "R parcial" y "R (la suya)" se modelan como `read`; el recorte fino (sin costos,
 * sólo lo suyo) lo hacen las reglas y la pantalla de cada módulo.
 */
export const MODULE_PERMISSIONS: Record<AppModule, Row> = {
  dashboard: row(["write", "read", "read"], ["write", "read", "read"]),
  // Fase 3. El catálogo lo ve toda la bodega (el punto busca qué vender); lo editan admin y
  // operaciones de la principal. Proveedores sólo en la principal. Los clientes siguen a ventas.
  catalog: row(["write", "read", "write"], ["read", "read", "read"]),
  suppliers: row(["write", "read", "write"], ["none", "none", "none"]),
  customers: row(["write", "write", "none"], ["write", "write", "none"]),
  inventoryGlobal: row(["write", "read", "write"], ["none", "none", "none"]),
  // Fase 5. Reparaciones: quien mueve el inventario de la principal (ventas no; D-5.3).
  repairs: row(["write", "none", "write"], ["none", "none", "none"]),
  purchaseOrders: row(["write", "none", "read"], ["none", "none", "none"]),
  assignments: row(["write", "write", "read"], ["none", "none", "none"]),
  locationInventory: row(["write", "read", "read"], ["write", "read", "write"]),
  sales: row(["write", "write", "none"], ["write", "write", "none"]),
  quotations: row(["write", "write", "none"], ["write", "write", "none"]),
  tickets: row(["write", "write", "read"], ["write", "write", "read"]),
  ledger: row(["write", "read", "none"], ["read", "none", "none"]),
  payments: row(["write", "none", "none"], ["none", "none", "none"]),
  reports: row(["write", "read", "none"], ["read", "none", "none"]),
  requests: row(["write", "write", "read"], ["write", "write", "write"]),
  team: row(["write", "none", "none"], ["write", "none", "none"]),
  branches: row(["write", "none", "none"], ["none", "none", "none"]),
  settings: row(["write", "none", "none"], ["write", "none", "none"]),
  // Ajustes 4: ventas también configura la tienda en línea de su ubicación (qué se publica,
  // mensaje, WhatsApp). Marca y Documentos PDF siguen en `settings`, sólo admin.
  storefront: row(["write", "write", "none"], ["write", "write", "none"]),
};

/** Acceso a un módulo en una ubicación. `role === null` sin dueño = sin acceso. El dueño de la
 * bodega es admin en todas sus ubicaciones (no tiene documento en `members`). */
export function getModuleAccess(
  module: AppModule,
  locationId: LocationId,
  role: LocationRole | null,
): ModuleAccess {
  if (!role) return "none";
  return MODULE_PERMISSIONS[module][locationKind(locationId)][role];
}

export function canSeeModule(
  module: AppModule,
  locationId: LocationId,
  role: LocationRole | null,
): boolean {
  return getModuleAccess(module, locationId, role) !== "none";
}

export function canWriteModule(
  module: AppModule,
  locationId: LocationId,
  role: LocationRole | null,
): boolean {
  return getModuleAccess(module, locationId, role) === "write";
}

/**
 * Precio de venta directa (`productPricing`, D-3.1): sólo admin y ventas de la bodega principal.
 * Espejo de `canPriceCatalog` en `firestore.rules`.
 */
export function canSeeDirectPrice(locationId: LocationId, role: LocationRole | null): boolean {
  return locationKind(locationId) === "main" && (role === "admin" || role === "ventas");
}

/** Costo promedio (`productCosts`): sólo admin de la bodega principal ("ventas ve sin costos"). */
export function canSeeCost(locationId: LocationId, role: LocationRole | null): boolean {
  return locationKind(locationId) === "main" && role === "admin";
}
