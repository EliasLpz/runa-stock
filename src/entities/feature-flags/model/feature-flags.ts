import { z } from "zod";

/**
 * Banderas globales de `appConfig/featureFlags` (las edita el super admin desde `/admin`). Cada
 * bodega puede tener las suyas en `workspaces/{wid}.featureOverrides` (Fase 15): una bodega sólo
 * puede quedar con un módulo APAGADO aunque la global esté encendida. El apagado global gana
 * siempre (D-15.4, decidido por Elias el 30-nov-2026): es el interruptor de incidentes.
 *
 * - `requireWorkspaceApproval` (D-9): una bodega nueva nace `pending` hasta que el super admin la
 *   aprueba. `firestore.rules` lee este mismo campo al validar el alta.
 * - El resto apaga módulos completos del dominio en toda la plataforma (p. ej. durante un
 *   incidente). Nacen encendidos: un módulo que todavía no existe no se ve por no existir, no por
 *   su bandera.
 */
export const FEATURE_FLAG_KEYS = [
  "requireWorkspaceApproval",
  "enablePurchaseOrders",
  "enableAssignments",
  "enableSales",
  "enableQuotations",
  "enableBranchLedger",
  "enableBranchRequests",
  "enableStorefronts",
  "enablePaymentDetails",
  "enableOnlinePayments",
] as const;
export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number];

/**
 * Banderas que admiten piloto por bodega (Fase 18, D-18.1). Cada una tiene su gemela
 * `pilot{Flag}` en `appConfig/featureFlags` (booleano, para que la regla no cambie de forma) y las
 * bodegas piloto la llevan en `workspaces/{wid}.featurePilots`, que escribe sólo `/api/admin`.
 */
export const PILOTABLE_FLAG_KEYS = [
  "enableOnlinePayments",
] as const satisfies readonly FeatureFlagKey[];
export type PilotableFlagKey = (typeof PILOTABLE_FLAG_KEYS)[number];

export const PILOT_FLAG_KEYS = ["pilotEnableOnlinePayments"] as const;
export type PilotFlagKey = (typeof PILOT_FLAG_KEYS)[number];

const PILOT_KEY_OF: Record<PilotableFlagKey, PilotFlagKey> = {
  enableOnlinePayments: "pilotEnableOnlinePayments",
};

export function pilotKeyOf(flag: PilotableFlagKey): PilotFlagKey {
  return PILOT_KEY_OF[flag];
}

export function isPilotableFlag(key: string): key is PilotableFlagKey {
  return (PILOTABLE_FLAG_KEYS as readonly string[]).includes(key);
}

/** Todas las llaves de `appConfig/featureFlags`: módulos y sus pilotos. */
export const FEATURE_FLAG_DOC_KEYS = [...FEATURE_FLAG_KEYS, ...PILOT_FLAG_KEYS] as const;

export const featureFlagsSchema = z.object(
  Object.fromEntries(FEATURE_FLAG_DOC_KEYS.map((key) => [key, z.boolean()])) as Record<
    FeatureFlagKey | PilotFlagKey,
    z.ZodBoolean
  >,
);
/** Las llaves de módulo más las de piloto. Ya resueltas para una bodega, sólo importan las de
 * módulo: el piloto ya se aplicó. */
export type FeatureFlags = Record<FeatureFlagKey | PilotFlagKey, boolean>;

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  requireWorkspaceApproval: true,
  enablePurchaseOrders: true,
  enableAssignments: true,
  enableSales: true,
  enableQuotations: true,
  enableBranchLedger: true,
  enableBranchRequests: true,
  enableStorefronts: true,
  enablePaymentDetails: true,
  // Nivel 2 del cobro (Mercado Pago): nace apagado para todos y se prueba por bodega (§9.1).
  enableOnlinePayments: false,
  pilotEnableOnlinePayments: false,
};

export const FEATURE_FLAG_META: Record<FeatureFlagKey, { label: string; description: string }> = {
  requireWorkspaceApproval: {
    label: "Aprobar bodegas nuevas",
    description:
      "Una bodega recién creada nace en revisión y no opera hasta que la apruebes. Apágalo sólo si quieres abrir el alta al público.",
  },
  enablePurchaseOrders: {
    label: "Órdenes de compra y recepción",
    description:
      "Compras por pieza o por lote surtido, recepción con escáner y prorrateo (Fase 4).",
  },
  enableAssignments: {
    label: "Asignaciones a puntos",
    description: "Mandar mercancía a los puntos con su precio y modo de pago (Fase 6).",
  },
  enableSales: {
    label: "Ventas",
    description: "Venta rápida y normal en bodega y puntos (Fase 7).",
  },
  enableQuotations: {
    label: "Cotizaciones",
    description: "Presupuestos y cotizaciones con PDF y WhatsApp (Fase 8).",
  },
  enableBranchLedger: {
    label: "Cuenta corriente y reportes",
    description: "Deuda de cada punto, abonos, estados de cuenta y reportes (Fase 9).",
  },
  enableBranchRequests: {
    label: "Solicitudes de punto",
    description: "Los puntos piden mercancía viendo disponibilidad sin precios (Fase 11).",
  },
  enableStorefronts: {
    label: "Tiendas públicas y tickets",
    description: "Tienda pública por ubicación y tickets de pedido (Fase 12).",
  },
  enablePaymentDetails: {
    label: "Datos de pago",
    description:
      "Cada ubicación publica su CLABE o link de pago y el cliente los ve en el seguimiento del ticket (Fase 17). Runa Stock no recibe ni verifica el dinero.",
  },
  enableOnlinePayments: {
    label: "Cobro en línea (Mercado Pago)",
    description:
      "Cada ubicación conecta su propia cuenta de Mercado Pago y cobra en línea; el dinero llega directo a su cuenta (Fase 18). Admite piloto por bodega.",
  },
};

/** Lee el documento crudo con los defaults debajo: un campo ausente vale su default, y un campo
 * que no es booleano se ignora en vez de romper la pantalla. */
export function parseFeatureFlags(data: Record<string, unknown> | undefined): FeatureFlags {
  const flags = { ...DEFAULT_FEATURE_FLAGS };
  for (const key of FEATURE_FLAG_DOC_KEYS) {
    if (typeof data?.[key] === "boolean") flags[key] = data[key] as boolean;
  }
  return flags;
}

// ------------------------------------------------------------------------------ por bodega

/** Las que se pueden ajustar por bodega: todas menos la aprobación de bodegas nuevas, que es de
 * la plataforma (decide cómo nace una bodega que todavía no existe). */
export const WORKSPACE_FLAG_KEYS = FEATURE_FLAG_KEYS.filter(
  (key): key is Exclude<FeatureFlagKey, "requireWorkspaceApproval"> =>
    key !== "requireWorkspaceApproval",
);
export type WorkspaceFlagKey = (typeof WORKSPACE_FLAG_KEYS)[number];

/** `false` apaga el módulo en esa bodega; sin la llave (o `true`, de antes de D-15.4), hereda la
 * global. */
export type FeatureOverrides = Partial<Record<WorkspaceFlagKey, boolean>>;

export const featureOverridesSchema = z
  .object(
    Object.fromEntries(WORKSPACE_FLAG_KEYS.map((key) => [key, z.boolean().optional()])) as Record<
      WorkspaceFlagKey,
      z.ZodOptional<z.ZodBoolean>
    >,
  )
  .strict();

function isWorkspaceFlagKey(key: string): key is WorkspaceFlagKey {
  return (WORKSPACE_FLAG_KEYS as readonly string[]).includes(key);
}

/** Lee `featureOverrides` crudo: sólo llaves conocidas con booleano; lo demás se ignora. */
export function parseFeatureOverrides(data: unknown): FeatureOverrides {
  const overrides: FeatureOverrides = {};
  if (!data || typeof data !== "object") return overrides;
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (isWorkspaceFlagKey(key) && typeof value === "boolean") overrides[key] = value;
  }
  return overrides;
}

/** Lee `featurePilots` crudo: sólo banderas que admiten piloto, sin repetir. */
export function parseFeaturePilots(data: unknown): PilotableFlagKey[] {
  if (!Array.isArray(data)) return [];
  return PILOTABLE_FLAG_KEYS.filter((key) => data.includes(key));
}

/** Lo que una bodega aporta a sus banderas: lo que apagó (D-15) y los pilotos en los que está
 * (D-18.1). */
export type WorkspaceFlagSettings = {
  featureOverrides?: FeatureOverrides | null;
  featurePilots?: readonly string[] | null;
};

/**
 * Banderas efectivas de una bodega (§9.3 del análisis de pasarela). Una sola función para el
 * cliente, el servidor y la tienda pública:
 *
 * `on(flag) = overrides[flag] !== false && (global[flag] || (global.pilot{Flag} && pilotos.includes(flag)))`
 *
 * - D-15.4: la bodega sólo apaga y el apagado global gana; un `true` guardado no enciende nada.
 * - D-18.1: con la global apagada y su piloto encendido, sólo las bodegas en piloto la tienen.
 *   Apagar la bodega gana también sobre su piloto, y con el piloto global apagado nadie la tiene
 *   (interruptor de incidentes).
 */
export function resolveFeatureFlags(
  global: FeatureFlags,
  settings: WorkspaceFlagSettings | null | undefined,
): FeatureFlags {
  const flags = { ...global };
  const overrides = settings?.featureOverrides;
  const pilots = settings?.featurePilots ?? [];
  for (const key of PILOTABLE_FLAG_KEYS) {
    flags[key] = global[key] || (global[pilotKeyOf(key)] && pilots.includes(key));
  }
  for (const key of WORKSPACE_FLAG_KEYS) {
    if (overrides?.[key] === false) flags[key] = false;
  }
  return flags;
}

/** Estado global de una bandera con piloto, como lo muestra `/admin`. */
export type GlobalFlagState = "off" | "pilot" | "on";

export function globalFlagState(flags: FeatureFlags, key: PilotableFlagKey): GlobalFlagState {
  if (flags[key]) return "on";
  return flags[pilotKeyOf(key)] ? "pilot" : "off";
}

/** Lo que se guarda en `appConfig/featureFlags` para cada estado (tabla de §9.3). */
export function globalFlagPatch(
  key: PilotableFlagKey,
  state: GlobalFlagState,
): Partial<FeatureFlags> {
  return { [key]: state === "on", [pilotKeyOf(key)]: state !== "off" };
}

export type FlagSource = "inherited" | "pilot" | "off";

/** Cómo está una bandera en una bodega, para el panel del super admin. Un `true` de antes de
 * D-15.4 cuenta como "hereda": ya no cambia nada. "Piloto" sólo existe en las que lo admiten, y
 * el apagado gana sobre él. */
export function overrideState(
  overrides: FeatureOverrides,
  key: WorkspaceFlagKey,
  pilots: readonly string[] = [],
): FlagSource {
  if (overrides[key] === false) return "off";
  return isPilotableFlag(key) && pilots.includes(key) ? "pilot" : "inherited";
}
