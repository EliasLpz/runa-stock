import {
  Contact,
  House,
  Package,
  ShieldCheck,
  Store,
  Truck,
  Users,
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
};

/**
 * Navegación del panel. Cada fase agrega sus módulos aquí (catálogo en la 3, compras en la 4…),
 * con su bandera y su permiso por ubicación desde la Fase 2.
 */
export const NAV_ITEMS: NavItem[] = [
  { key: "inicio", label: "Inicio", icon: House, path: "/inicio", module: "dashboard" },
  { key: "catalogo", label: "Catálogo", icon: Package, path: "/catalogo", module: "catalog" },
  {
    key: "proveedores",
    label: "Proveedores",
    icon: Truck,
    path: "/proveedores",
    module: "suppliers",
  },
  { key: "clientes", label: "Clientes", icon: Contact, path: "/clientes", module: "customers" },
  { key: "puntos", label: "Puntos", icon: Store, path: "/puntos", module: "branches" },
  { key: "equipo", label: "Equipo", icon: Users, path: "/equipo", module: "team" },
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
