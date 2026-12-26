import {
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
  ShoppingBag,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { AppModule } from "@/entities/team";

/**
 * Secciones del menú lateral, por TAREA (Fase 28): lo que se hace a diario arriba (vender, mover
 * mercancía, cobrar) y lo que se toca una vez al mes en "Configuración", plegada. El orden aquí es
 * el orden en pantalla. Inicio va solo y sin encabezado.
 */
export const NAV_GROUPS = [
  { key: "inicio", title: null },
  // Las tres formas de vender juntas (Ajustes 9). Siguen siendo documentos distintos: la
  // cotización congela precio y condiciones y recibe anticipo; la venta mueve inventario al momento.
  { key: "vender", title: "Vender" },
  // El ciclo de la mercancía: lo que hay → qué es → lo que llega → lo que sale a los puntos.
  { key: "mercancia", title: "Mercancía" },
  { key: "dinero", title: "Dinero" },
  { key: "configuracion", title: "Configuración", collapsible: true },
  { key: "plataforma", title: "Plataforma" },
] as const satisfies readonly { key: string; title: string | null; collapsible?: boolean }[];

export type NavGroupKey = (typeof NAV_GROUPS)[number]["key"];

export type NavItem = {
  key: string;
  group: NavGroupKey;
  label: string;
  /** Etiqueta de la pestaña del teléfono (cabe en un quinto de pantalla). */
  short?: string;
  icon: LucideIcon;
  /** Ruta dentro de la bodega (`/{slug}{path}`) o absoluta si `absolute`. */
  path: string;
  absolute?: boolean;
  platformAdminOnly?: boolean;
  /** Módulo que decide si se ve: bandera, cuenta y rol en la ubicación activa (Fase 19,
   * `useModuleAccess`). La bandera de cada módulo vive en `MODULE_FLAG` (entities). */
  module?: AppModule;
  /** Otro módulo que también lo abre (Existencias en la principal: la de la ubicación o la de toda
   * la bodega, D-28.5). */
  altModule?: AppModule;
  /** Sólo en un punto (en la principal lo cubre otro módulo). */
  branchOnly?: boolean;
  /** Sólo en la bodega principal (lo de toda la bodega, como la marca). */
  mainOnly?: boolean;
  /** Otras rutas en las que el enlace cuenta como activo (las pestañas de Ajustes). */
  matchPaths?: string[];
  /** Palabras con las que alguien lo buscaría en "Ir a…" (D-28.6), además de su etiqueta. */
  keywords?: string[];
  /** Pendientes que pide atención (lo llena `useNavItems`). */
  badge?: number;
};

/**
 * Navegación del panel. El menú lateral los agrupa según `NAV_GROUPS`; las pestañas del teléfono
 * salen de `MOBILE_TAB_PRIORITY`, no del orden de esta lista. Las rutas no cambian aunque cambie la
 * etiqueta (D-28.2): enlaces de correos, push y la guía siguen sirviendo.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    key: "inicio",
    group: "inicio",
    label: "Inicio",
    icon: House,
    path: "/inicio",
    module: "dashboard",
    keywords: ["tablero", "resumen", "hoy"],
  },
  {
    key: "ventas",
    group: "vender",
    label: "Ventas",
    icon: Receipt,
    path: "/ventas",
    module: "sales",
    keywords: ["vender", "nota", "venta normal", "historial", "cobrar"],
  },
  {
    key: "cotizaciones",
    group: "vender",
    label: "Cotizaciones",
    short: "Cotizar",
    icon: FileText,
    path: "/cotizaciones",
    module: "quotations",
    keywords: ["cotizar", "presupuesto", "anticipo", "apartado"],
  },
  {
    key: "tickets",
    group: "vender",
    label: "Pedidos en línea",
    short: "Pedidos",
    icon: ShoppingBag,
    path: "/tickets",
    module: "tickets",
    keywords: ["tickets", "pedido", "tienda", "en línea", "web"],
  },
  {
    // En la principal junta las existencias de toda la bodega y las de la principal (D-28.5).
    key: "existencias",
    group: "mercancia",
    label: "Existencias",
    icon: PackageOpen,
    path: "/existencias",
    module: "locationInventory",
    altModule: "inventoryGlobal",
    matchPaths: ["/inventario", "/reparaciones"],
    keywords: ["inventario", "stock", "almacén", "qué tengo", "piezas", "reparaciones", "precio"],
  },
  {
    // El catálogo es el diccionario de la bodega (Ajustes 9): un punto trabaja con sus Existencias.
    key: "catalogo",
    group: "mercancia",
    label: "Productos",
    icon: Package,
    path: "/catalogo",
    module: "catalog",
    mainOnly: true,
    keywords: ["catálogo", "artículo", "código", "alta", "nuevo producto"],
  },
  {
    key: "compras",
    group: "mercancia",
    label: "Compras",
    icon: ClipboardList,
    path: "/compras",
    module: "purchaseOrders",
    keywords: ["órdenes de compra", "recibir", "llegó", "entrada", "lote", "proveedor"],
  },
  {
    key: "asignaciones",
    group: "mercancia",
    label: "Envíos a puntos",
    short: "Envíos",
    icon: Send,
    path: "/asignaciones",
    module: "assignments",
    keywords: ["asignaciones", "asignar", "mandar", "enviar", "traspaso"],
  },
  {
    key: "solicitudes",
    group: "mercancia",
    label: "Surtido de puntos",
    short: "Surtido",
    icon: Inbox,
    path: "/solicitudes",
    module: "requests",
    keywords: ["solicitudes", "pedir surtido", "me falta", "resurtir"],
  },
  {
    key: "clientes",
    group: "dinero",
    label: "Clientes",
    icon: Contact,
    path: "/clientes",
    module: "customers",
    keywords: ["cliente", "descuento", "preferente"],
  },
  {
    // "Cobranza" en la principal, "Mi saldo" en un punto (lo pone `useNavItems`).
    key: "cuentas",
    group: "dinero",
    label: "Cobranza",
    icon: Wallet,
    path: "/cuentas",
    module: "ledger",
    keywords: ["cuentas", "me deben", "deuda", "abono", "pago", "saldo", "registrar pago"],
  },
  {
    key: "reportes",
    group: "dinero",
    label: "Reportes",
    icon: ChartColumn,
    path: "/reportes",
    module: "reports",
    keywords: ["ganancia", "utilidad", "merma", "contador", "vendedor"],
  },
  {
    key: "puntos",
    group: "configuracion",
    label: "Puntos",
    icon: Store,
    path: "/puntos",
    module: "branches",
    keywords: ["sucursal", "puntos de venta"],
  },
  {
    key: "equipo",
    group: "configuracion",
    label: "Equipo",
    icon: Users,
    path: "/equipo",
    module: "team",
    keywords: ["empleados", "invitar", "roles", "usuarios"],
  },
  {
    key: "directorio",
    group: "configuracion",
    label: "Directorio",
    icon: BookUser,
    path: "/directorio",
    module: "branches",
    mainOnly: true,
    keywords: ["contactos", "encargado", "fichas"],
  },
  {
    key: "proveedores",
    group: "configuracion",
    label: "Proveedores",
    icon: Truck,
    path: "/proveedores",
    module: "suppliers",
    keywords: ["proveedor", "reparar", "taller"],
  },
  {
    // Tienda en línea, Cobro, Entrega, Marca, Documentos PDF y Mensajes, en pestañas (`SettingsTabs`).
    key: "ajustes",
    group: "configuracion",
    label: "Ajustes",
    icon: Settings,
    path: "/ajustes",
    module: "settings",
    matchPaths: ["/tienda", "/cobro", "/entrega", "/marca", "/documentos", "/mensajes"],
    keywords: [
      "tienda en línea",
      "cobro",
      "entrega",
      "marca",
      "logo",
      "colores",
      "pdf",
      "mensajes",
      "whatsapp",
    ],
  },
  {
    key: "admin",
    group: "plataforma",
    label: "Super admin",
    icon: ShieldCheck,
    path: "/admin",
    platformAdminOnly: true,
  },
];

/**
 * Pestañas del teléfono (D-28.3): las cuatro primeras de esta lista que el rol vea; lo demás va en
 * "Más". Por tarea, no por el orden del menú: el punto vende desde el teléfono y necesita
 * Existencias a un toque.
 */
export const MOBILE_TAB_PRIORITY = [
  "inicio",
  "ventas",
  "existencias",
  "compras",
  "cotizaciones",
  "tickets",
  "solicitudes",
] as const;

export const MAX_MOBILE_TABS = 5;

/** Reparte lo visible entre las pestañas del teléfono y la hoja "Más": primero las de
 * `MOBILE_TAB_PRIORITY`, luego las demás en el orden del menú. Con cinco o menos caben todas; con
 * más, cuatro pestañas y el resto en "Más" (en el orden del menú). */
export function splitMobileTabs(items: NavItem[]): { tabs: NavItem[]; more: NavItem[] } {
  const priority: readonly string[] = MOBILE_TAB_PRIORITY;
  const rank = (item: NavItem) => {
    const index = priority.indexOf(item.key);
    return index === -1 ? priority.length : index;
  };
  // `sort` es estable: las que no tienen prioridad conservan el orden del menú.
  const ordered = [...items].sort((a, b) => rank(a) - rank(b));
  if (ordered.length <= MAX_MOBILE_TABS) return { tabs: ordered, more: [] };
  const tabs = ordered.slice(0, MAX_MOBILE_TABS - 1);
  return { tabs, more: items.filter((item) => !tabs.includes(item)) };
}

export function navHref(item: NavItem, slug: string): string {
  return item.absolute ? item.path : `/${slug}${item.path}`;
}

/** ¿El enlace corresponde a la pantalla abierta? (también sus subrutas y `matchPaths`). */
export function isNavItemActive(item: NavItem, slug: string, pathname: string): boolean {
  const hrefs = [navHref(item, slug), ...(item.matchPaths ?? []).map((path) => `/${slug}${path}`)];
  return hrefs.some((href) => pathname === href || pathname.startsWith(`${href}/`));
}
