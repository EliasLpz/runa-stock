import type { FeatureFlagKey } from "@/entities/feature-flags";
import {
  BookOpen,
  BookUser,
  ChartColumn,
  ClipboardList,
  Contact,
  FileText,
  Inbox,
  House,
  Package,
  PackageOpen,
  Receipt,
  Send,
  Settings,
  ShieldCheck,
  Store,
  Ticket,
  Warehouse,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { AppModule } from "@/entities/team";

/** Secciones del menú lateral (patrón de Runa Forge): el orden aquí es el orden en pantalla. */
export const NAV_GROUPS = [
  { key: "operacion", title: "Operación" },
  { key: "mercancia", title: "Mercancía" },
  { key: "dinero", title: "Dinero" },
  { key: "contactos", title: "Contactos" },
  { key: "organizacion", title: "Organización" },
  { key: "ajustes", title: "Ajustes" },
  { key: "ayuda", title: "Ayuda" },
  { key: "plataforma", title: "Plataforma" },
] as const;

export type NavGroupKey = (typeof NAV_GROUPS)[number]["key"];

export type NavItem = {
  key: string;
  group: NavGroupKey;
  label: string;
  icon: LucideIcon;
  /** Ruta dentro de la bodega (`/{slug}{path}`) o absoluta si `absolute`. */
  path: string;
  absolute?: boolean;
  platformAdminOnly?: boolean;
  /** Módulo de la matriz §9.2 que decide si se ve en la ubicación activa. */
  module?: AppModule;
  /** Bandera global que apaga el módulo (Fase 15 suma los overrides por bodega). */
  flag?: FeatureFlagKey;
  /** Sólo en un punto (en la principal lo cubre otro módulo). */
  branchOnly?: boolean;
  /** Sólo en la bodega principal (lo de toda la bodega, como la marca). */
  mainOnly?: boolean;
  /** Otras rutas en las que el enlace cuenta como activo (las pestañas de Ajustes). */
  matchPaths?: string[];
  /** Pendientes que pide atención (lo llena `useNavItems`). */
  badge?: number;
};

/**
 * Navegación del panel. Cada fase agrega sus módulos aquí (catálogo en la 3, compras en la 4…),
 * con su bandera y su permiso por ubicación desde la Fase 2. Van en el orden de `NAV_GROUPS`: el
 * menú inferior del teléfono toma los primeros como pestañas.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    key: "inicio",
    group: "operacion",
    label: "Inicio",
    icon: House,
    path: "/inicio",
    module: "dashboard",
  },
  {
    key: "ventas",
    group: "operacion",
    label: "Ventas",
    icon: Receipt,
    path: "/ventas",
    module: "sales",
    flag: "enableSales",
  },
  {
    key: "cotizaciones",
    group: "operacion",
    label: "Cotizaciones",
    icon: FileText,
    path: "/cotizaciones",
    module: "quotations",
    flag: "enableQuotations",
  },
  {
    key: "tickets",
    group: "operacion",
    label: "Tickets",
    icon: Ticket,
    path: "/tickets",
    module: "tickets",
    flag: "enableStorefronts",
  },
  {
    key: "existencias",
    group: "operacion",
    label: "Existencias",
    icon: PackageOpen,
    path: "/existencias",
    module: "locationInventory",
    branchOnly: true,
  },
  {
    key: "solicitudes",
    group: "operacion",
    label: "Solicitudes",
    icon: Inbox,
    path: "/solicitudes",
    module: "requests",
    flag: "enableBranchRequests",
  },
  {
    key: "catalogo",
    group: "mercancia",
    label: "Catálogo",
    icon: Package,
    path: "/catalogo",
    module: "catalog",
  },
  {
    key: "inventario",
    group: "mercancia",
    label: "Inventario",
    icon: Warehouse,
    path: "/inventario",
    module: "inventoryGlobal",
  },
  {
    key: "asignaciones",
    group: "mercancia",
    label: "Asignaciones",
    icon: Send,
    path: "/asignaciones",
    module: "assignments",
    flag: "enableAssignments",
  },
  {
    key: "compras",
    group: "mercancia",
    label: "Órdenes de compra",
    icon: ClipboardList,
    path: "/compras",
    module: "purchaseOrders",
    flag: "enablePurchaseOrders",
  },
  {
    key: "cuentas",
    group: "dinero",
    label: "Cuentas",
    icon: Wallet,
    path: "/cuentas",
    module: "ledger",
    flag: "enableBranchLedger",
  },
  {
    key: "reportes",
    group: "dinero",
    label: "Reportes",
    icon: ChartColumn,
    path: "/reportes",
    module: "reports",
  },
  {
    key: "directorio",
    group: "contactos",
    label: "Directorio",
    icon: BookUser,
    path: "/directorio",
    module: "branches",
    mainOnly: true,
  },
  {
    key: "clientes",
    group: "contactos",
    label: "Clientes",
    icon: Contact,
    path: "/clientes",
    module: "customers",
  },
  {
    key: "proveedores",
    group: "contactos",
    label: "Proveedores",
    icon: Truck,
    path: "/proveedores",
    module: "suppliers",
  },
  {
    key: "puntos",
    group: "organizacion",
    label: "Puntos",
    icon: Store,
    path: "/puntos",
    module: "branches",
  },
  {
    key: "equipo",
    group: "organizacion",
    label: "Equipo",
    icon: Users,
    path: "/equipo",
    module: "team",
  },
  {
    // Tienda en línea, Marca y Documentos PDF viven juntos, en pestañas (`SettingsTabs`).
    key: "ajustes",
    group: "ajustes",
    label: "Ajustes",
    icon: Settings,
    path: "/ajustes",
    module: "settings",
    matchPaths: ["/tienda", "/marca", "/documentos"],
  },
  { key: "guia", group: "ayuda", label: "Guía", icon: BookOpen, path: "/guia", absolute: true },
  {
    key: "admin",
    group: "plataforma",
    label: "Super admin",
    icon: ShieldCheck,
    path: "/admin",
    platformAdminOnly: true,
  },
];

export function navHref(item: NavItem, slug: string): string {
  return item.absolute ? item.path : `/${slug}${item.path}`;
}

/** ¿El enlace corresponde a la pantalla abierta? (también sus subrutas y `matchPaths`). */
export function isNavItemActive(item: NavItem, slug: string, pathname: string): boolean {
  const hrefs = [navHref(item, slug), ...(item.matchPaths ?? []).map((path) => `/${slug}${path}`)];
  return hrefs.some((href) => pathname === href || pathname.startsWith(`${href}/`));
}
