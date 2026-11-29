import { House, ShieldCheck, type LucideIcon } from "lucide-react";

export type NavItem = {
  key: string;
  label: string;
  icon: LucideIcon;
  /** Ruta dentro de la bodega (`/{slug}{path}`) o absoluta si `absolute`. */
  path: string;
  absolute?: boolean;
  platformAdminOnly?: boolean;
};

/**
 * Navegación del panel. Cada fase agrega sus módulos aquí (catálogo en la 3, compras en la 4…),
 * con su bandera y su permiso por ubicación desde la Fase 2.
 */
export const NAV_ITEMS: NavItem[] = [
  { key: "inicio", label: "Inicio", icon: House, path: "/inicio" },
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
