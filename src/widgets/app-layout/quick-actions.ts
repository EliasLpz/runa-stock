import {
  ClipboardCheck,
  FileText,
  HandCoins,
  Inbox,
  PackageOpen,
  PackagePlus,
  Plus,
  Receipt,
  Send,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { AppModule } from "@/entities/team";
import { ACTION_PARAM } from "@/shared/hooks/useUrlAction";

/** Lo que una acción necesita saber de la sesión (lo arma `useQuickActions`). */
export type QuickActionContext = {
  atMain: boolean;
  /** Módulo abierto: bandera, cuenta y rol (`useModuleAccess().isOpen`). */
  open: (module: AppModule) => boolean;
  /** Abierto y con escritura en la ubicación activa. */
  write: (module: AppModule) => boolean;
  /** Admin de la principal: ve costos y mete mercancía sin orden (`useInventoryAccess`). */
  seesCosts: boolean;
};

export type QuickAction = {
  key: string;
  label: string;
  /** Una línea corta bajo la etiqueta (en Inicio). */
  hint: string;
  icon: LucideIcon;
  /** `quickSale` abre el cajón de venta rápida; si no, `path` dentro de la bodega. */
  quickSale?: boolean;
  path?: string;
  /** Sale en "¿Qué quieres hacer?" de Inicio (si no, sólo en "Ir a…"). */
  home: boolean;
  keywords: string[];
  when: (context: QuickActionContext) => boolean;
};

/**
 * Acciones del día, en orden de prioridad (D-28.4). Inicio enseña las primeras `MAX_HOME_ACTIONS`
 * que el rol puede hacer; "Ir a…" las enseña todas. La condición repite la del botón que abre cada
 * pantalla: es visibilidad, lo que de verdad se puede hacer lo deciden reglas y rutas.
 */
export const QUICK_ACTIONS: QuickAction[] = [
  {
    key: "vender",
    label: "Vender",
    hint: "Venta rápida",
    icon: Zap,
    quickSale: true,
    home: true,
    keywords: ["venta rápida", "cobrar", "carrito", "vender"],
    when: (c) => c.write("sales"),
  },
  {
    key: "entrada",
    label: "Meter mercancía",
    hint: "Lo que te llegó",
    icon: PackagePlus,
    path: `/existencias?${ACTION_PARAM}=entrada`,
    home: true,
    keywords: ["entrada", "recibir", "llegó", "agregar inventario", "sin orden", "dar de alta"],
    when: (c) => c.atMain && c.seesCosts && c.open("inventoryGlobal"),
  },
  {
    key: "recibir",
    label: "Recibir compra",
    hint: "De una orden",
    icon: ClipboardCheck,
    path: "/compras",
    home: true,
    keywords: ["recibir", "orden de compra", "llegó", "contar"],
    when: (c) => c.atMain && c.open("purchaseOrders"),
  },
  {
    key: "producto",
    label: "Nuevo producto",
    hint: "Darlo de alta",
    icon: Plus,
    path: `/catalogo?${ACTION_PARAM}=nuevo`,
    home: true,
    keywords: ["alta", "agregar producto", "catálogo", "artículo"],
    when: (c) => c.atMain && c.write("catalog"),
  },
  {
    key: "existencias",
    label: "Ver existencias",
    hint: "Lo que tienes",
    icon: PackageOpen,
    path: "/existencias",
    home: true,
    keywords: ["inventario", "stock", "qué tengo", "buscar producto"],
    when: (c) => c.open("locationInventory") || (c.atMain && c.open("inventoryGlobal")),
  },
  {
    key: "enviar",
    label: "Mandar a un punto",
    hint: "Marca y asigna",
    icon: Send,
    path: "/existencias",
    home: true,
    keywords: ["asignar", "enviar", "traspaso", "mandar"],
    when: (c) => c.atMain && c.write("assignments") && c.open("inventoryGlobal"),
  },
  {
    key: "cotizar",
    label: "Cotizar",
    hint: "Nueva cotización",
    icon: FileText,
    path: "/cotizaciones/nueva",
    home: true,
    keywords: ["cotización", "presupuesto", "apartado"],
    when: (c) => c.write("quotations"),
  },
  {
    key: "surtido",
    label: "Pedir surtido",
    hint: "A la bodega",
    icon: Inbox,
    path: `/solicitudes?${ACTION_PARAM}=nueva`,
    home: true,
    keywords: ["solicitud", "me falta", "resurtir", "pedir"],
    when: (c) => !c.atMain && c.write("requests"),
  },
  {
    key: "pago",
    label: "Registrar pago",
    hint: "De un punto",
    icon: HandCoins,
    path: "/cuentas",
    home: true,
    keywords: ["abono", "pago", "me deben", "cobranza"],
    when: (c) => c.atMain && c.write("ledger"),
  },
  {
    key: "venta-normal",
    label: "Venta normal",
    hint: "Con cliente y nota",
    icon: Receipt,
    path: "/ventas/nueva",
    home: false,
    keywords: ["venta", "nota", "cliente"],
    when: (c) => c.write("sales"),
  },
];

export const MAX_HOME_ACTIONS = 6;

/** Las acciones que la sesión puede hacer, en orden de prioridad. */
export function availableActions(context: QuickActionContext): QuickAction[] {
  return QUICK_ACTIONS.filter((action) => action.when(context));
}

/** Las de Inicio: las primeras que el rol puede hacer, hasta `MAX_HOME_ACTIONS`. */
export function homeActions(context: QuickActionContext): QuickAction[] {
  return availableActions(context)
    .filter((action) => action.home)
    .slice(0, MAX_HOME_ACTIONS);
}
