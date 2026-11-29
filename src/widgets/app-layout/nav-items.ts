import type { FeatureFlagKey } from "@/entities/feature-flags";
import {
  BookOpen,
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
  ShieldCheck,
  Palette,
  ShoppingBag,
  Store,
  Ticket,
  Warehouse,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { AppModule } from "@/entities/team";

export type NavItem = {
  key: string;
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
  /** Pendientes que pide atención (lo llena `useNavItems`). */
  badge?: number;
};

/**
 * Navegación del panel. Cada fase agrega sus módulos aquí (catálogo en la 3, compras en la 4…),
 * con su bandera y su permiso por ubicación desde la Fase 2.
 */
export const NAV_ITEMS: NavItem[] = [
  { key: "inicio", label: "Inicio", icon: House, path: "/inicio", module: "dashboard" },
  {
    key: "ventas",
    label: "Ventas",
    icon: Receipt,
    path: "/ventas",
    module: "sales",
    flag: "enableSales",
  },
  {
    key: "cotizaciones",
    label: "Cotizaciones",
    icon: FileText,
    path: "/cotizaciones",
    module: "quotations",
    flag: "enableQuotations",
  },
  {
    key: "tickets",
    label: "Tickets",
    icon: Ticket,
    path: "/tickets",
    module: "tickets",
    flag: "enableStorefronts",
  },
  {
    key: "tienda",
    label: "Tienda en línea",
    icon: ShoppingBag,
    path: "/tienda",
    module: "settings",
    flag: "enableStorefronts",
  },
  {
    key: "existencias",
    label: "Existencias",
    icon: PackageOpen,
    path: "/existencias",
    module: "locationInventory",
    branchOnly: true,
  },
  {
    key: "solicitudes",
    label: "Solicitudes",
    icon: Inbox,
    path: "/solicitudes",
    module: "requests",
    flag: "enableBranchRequests",
  },
  { key: "catalogo", label: "Catálogo", icon: Package, path: "/catalogo", module: "catalog" },
  {
    key: "inventario",
    label: "Inventario",
    icon: Warehouse,
    path: "/inventario",
    module: "inventoryGlobal",
  },
  {
    key: "asignaciones",
    label: "Asignaciones",
    icon: Send,
    path: "/asignaciones",
    module: "assignments",
    flag: "enableAssignments",
  },
  {
    key: "compras",
    label: "Compras",
    icon: ClipboardList,
    path: "/compras",
    module: "purchaseOrders",
    flag: "enablePurchaseOrders",
  },
  {
    key: "proveedores",
    label: "Proveedores",
    icon: Truck,
    path: "/proveedores",
    module: "suppliers",
  },
  {
    key: "cuentas",
    label: "Cuentas",
    icon: Wallet,
    path: "/cuentas",
    module: "ledger",
    flag: "enableBranchLedger",
  },
  { key: "reportes", label: "Reportes", icon: ChartColumn, path: "/reportes", module: "reports" },
  { key: "clientes", label: "Clientes", icon: Contact, path: "/clientes", module: "customers" },
  { key: "puntos", label: "Puntos", icon: Store, path: "/puntos", module: "branches" },
  { key: "equipo", label: "Equipo", icon: Users, path: "/equipo", module: "team" },
  {
    key: "marca",
    label: "Marca",
    icon: Palette,
    path: "/marca",
    module: "settings",
    mainOnly: true,
  },
  { key: "guia", label: "Guía", icon: BookOpen, path: "/guia", absolute: true },
  {
    key: "admin",
    label: "Super admin",
    icon: ShieldCheck,
    path: "/admin",
    absolute: true,
    platformAdminOnly: true,
  },
];

export function navHref(item: NavItem, slug: string): string {
  return item.absolute ? item.path : `/${slug}${item.path}`;
}
