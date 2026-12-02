import type { FeatureFlagKey, FeatureFlags } from "@/entities/feature-flags/model/feature-flags";
import type { LocationId, LocationRole } from "@/entities/location";
import { APP_MODULES, canSeeModule, type AppModule } from "@/entities/team/model/permissions";

/**
 * Fase 19 · Módulos por cuenta. Una sola respuesta a "¿este módulo está abierto para esta sesión?"
 * para el menú, la pantalla, el servidor y (en su versión de reglas) Firestore.
 *
 * La lección viene de Runa Forge (FIX-2029): el guard y el menú decidían cada uno por su lado y
 * divergieron, y el módulo apagado seguía en el menú. Aquí había el mismo defecto al revés: el
 * menú miraba las banderas y `ModuleGuard` no, así que `/ventas` abría con Ventas apagado.
 *
 * Capas, de la que más manda a la que menos. Todas sólo APAGAN (como D-15.4):
 * 1. Bandera global (`appConfig/featureFlags`), 2. bandera de la bodega (`featureOverrides`):
 *    llegan aquí ya resueltas por `resolveFeatureFlags`.
 * 3. Cuenta (`users/{uid}.blockedModules`, D-19.1): esa persona no lo ve en ninguna bodega.
 * 4. Rol en la ubicación activa (`MODULE_PERMISSIONS`, §9.2).
 */

/** Módulo → la bandera que lo apaga. Antes vivía en `NAV_ITEMS` (widgets); bajó aquí para que el
 * servidor use la misma tabla. Lo que no está aquí no tiene bandera (se apaga sólo por cuenta). */
export const MODULE_FLAG: Partial<Record<AppModule, FeatureFlagKey>> = {
  sales: "enableSales",
  quotations: "enableQuotations",
  tickets: "enableStorefronts",
  storefront: "enableStorefronts",
  purchaseOrders: "enablePurchaseOrders",
  assignments: "enableAssignments",
  requests: "enableBranchRequests",
  ledger: "enableBranchLedger",
};

/** Módulos que el super admin puede apagar a una cuenta, agrupados como el menú. `payments` no
 * tiene pantalla propia (los abonos viven en Cuentas y en cada venta), así que no se ofrece. */
export const MODULE_GROUPS: { title: string; modules: AppModule[] }[] = [
  { title: "Inicio", modules: ["dashboard"] },
  { title: "Ventas", modules: ["sales", "quotations", "tickets"] },
  {
    title: "Mercancía",
    modules: [
      "catalog",
      "purchaseOrders",
      "inventoryGlobal",
      "repairs",
      "assignments",
      "locationInventory",
      "requests",
    ],
  },
  { title: "Dinero", modules: ["ledger", "reports"] },
  { title: "Contactos", modules: ["customers", "suppliers"] },
  { title: "Organización", modules: ["branches", "team"] },
  { title: "Ajustes", modules: ["storefront", "settings"] },
];

/** Los que no se ofrecen en el panel, a propósito. Una prueba fija que todo `AppModule` esté en un
 * grupo o aquí: un módulo nuevo olvidado no se podría apagar y nadie lo notaría. */
export const UNBLOCKABLE_MODULES: readonly AppModule[] = ["payments"];

export const BLOCKABLE_MODULES: readonly AppModule[] = MODULE_GROUPS.flatMap(
  (group) => group.modules,
);

export const MODULE_LABELS: Record<AppModule, string> = {
  dashboard: "Inicio",
  sales: "Ventas",
  quotations: "Cotizaciones",
  tickets: "Tickets",
  catalog: "Catálogo",
  purchaseOrders: "Órdenes de compra",
  inventoryGlobal: "Inventario",
  repairs: "Reparaciones",
  assignments: "Asignaciones",
  locationInventory: "Existencias",
  requests: "Solicitudes",
  ledger: "Cuentas",
  payments: "Abonos",
  reports: "Reportes",
  customers: "Clientes",
  suppliers: "Proveedores",
  branches: "Puntos y directorio",
  team: "Equipo",
  storefront: "Tienda en línea y cobro",
  settings: "Marca y documentos PDF",
};

export const MAX_BLOCK_NOTE_LENGTH = 200;

function isBlockableModule(value: unknown): value is AppModule {
  return typeof value === "string" && (BLOCKABLE_MODULES as readonly string[]).includes(value);
}

/** Lee `blockedModules` crudo: sólo módulos que se pueden apagar, sin repetir, en el orden del
 * menú. Lo demás se ignora en vez de romper la sesión. */
export function parseBlockedModules(raw: unknown): AppModule[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set(raw.filter(isBlockableModule));
  return BLOCKABLE_MODULES.filter((module) => set.has(module));
}

/** ¿La bandera (global + bodega + piloto, ya resuelta) deja abierto el módulo? */
export function isModuleFlagOn(module: AppModule, flags: FeatureFlags): boolean {
  const flag = MODULE_FLAG[module];
  return !flag || flags[flag];
}

/** Por qué está cerrado: `flag` (plataforma o bodega), `account` (Fase 19) o `role`. */
export type ModuleBlockReason = "flag" | "account" | "role";

export type ResolveModuleBlockInput = {
  module: AppModule;
  flags: FeatureFlags;
  blockedModules: readonly AppModule[];
  locationId: LocationId | null;
  role: LocationRole | null;
};

/** Devuelve el MOTIVO y no un booleano: la pantalla explica cuál capa cerró la puerta. */
export function resolveModuleBlock({
  module,
  flags,
  blockedModules,
  locationId,
  role,
}: ResolveModuleBlockInput): ModuleBlockReason | null {
  if (!isModuleFlagOn(module, flags)) return "flag";
  if (blockedModules.includes(module)) return "account";
  if (locationId === null || !canSeeModule(module, locationId, role)) return "role";
  return null;
}

export function isModuleOpen(input: ResolveModuleBlockInput): boolean {
  return resolveModuleBlock(input) === null;
}

/** Todos los `AppModule` que ni se agrupan ni se excluyen a propósito. Debe quedar vacío. */
export function ungroupedModules(): AppModule[] {
  return APP_MODULES.filter(
    (module) => !BLOCKABLE_MODULES.includes(module) && !UNBLOCKABLE_MODULES.includes(module),
  );
}
