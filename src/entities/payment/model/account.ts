import { z } from "zod";
import { MAIN_LOCATION_ID, type LocationRole } from "@/entities/location";
import { MIN_ONLINE_CENTS } from "./intent";
import { PAYMENT_PROVIDER_IDS } from "./provider";

/**
 * Cuenta de cobro en línea de una ubicación (Fase 18, §6.1): `paymentAccounts/{locationId}`. La
 * escriben las rutas `/api/payments/*`; la lee sólo el admin de esa ubicación (D-P3). Desconectar
 * la archiva (no se borra) y borra sus secretos.
 */
export const PAYMENT_ACCOUNT_STATUSES = ["active", "needs_reconnect", "disconnected"] as const;
export type PaymentAccountStatus = (typeof PAYMENT_ACCOUNT_STATUSES)[number];

export const PAYMENT_ACCOUNT_STATUS_LABELS: Record<PaymentAccountStatus, string> = {
  active: "Activa",
  needs_reconnect: "Reconectar",
  disconnected: "Desconectada",
};

export const DISCONNECT_REASONS = ["manual", "admin_left", "branch_archived"] as const;
export type DisconnectReason = (typeof DISCONNECT_REASONS)[number];

export const DISCONNECT_REASON_LABELS: Record<DisconnectReason, string> = {
  manual: "Se desconectó a mano",
  admin_left: "Quien la conectó ya no es admin de esta ubicación",
  branch_archived: "El punto se archivó",
};

/**
 * ¿Cuándo se cobra? (Fase 18.5, §5): al confirmar (por omisión, el punto genera el enlace al
 * vender o cotizar) o al pedir (la tienda cobra antes de levantar el ticket).
 */
export const COLLECT_AT = ["on_confirm", "on_order"] as const;
export type CollectAt = (typeof COLLECT_AT)[number];

export const COLLECT_AT_LABELS: Record<CollectAt, string> = {
  on_confirm: "Al confirmar el pedido",
  on_order: "Al pedir en la tienda",
};

/** Tope del pedido mínimo configurable ($100,000): evita un error de dedo que cierre la tienda. */
export const MAX_MIN_ORDER_CENTS = 10_000_000;

export const paymentAccountSchema = z.object({
  locationId: z.string(),
  provider: z.enum(PAYMENT_PROVIDER_IDS),
  externalUserId: z.string(),
  externalLabel: z.string().nullable().default(null),
  status: z.enum(PAYMENT_ACCOUNT_STATUSES),
  liveMode: z.boolean().default(true),
  tokenExpiresAt: z.number().nullable().default(null),
  connectedBy: z.string(),
  connectedByName: z.string().nullable().default(null),
  connectedAt: z.number(),
  updatedAt: z.number().nullable().default(null),
  disconnectedAt: z.number().nullable().default(null),
  disconnectReason: z.enum(DISCONNECT_REASONS).nullable().default(null),
  collectAt: z.enum(COLLECT_AT).default("on_confirm").catch("on_confirm"),
  /** OXXO y efectivo al pedir (D-P9): tardan hasta 3 días y no apartan existencia. */
  acceptDelayed: z.boolean().default(false).catch(false),
  /**
   * Pedido mínimo para pagar al pedir en la tienda, en centavos y sin contar el envío. `null` = el
   * piso de Mercado Pago (`MIN_ONLINE_CENTS`, $10); nunca menos que ese piso.
   */
  minOrderCents: z
    .number()
    .int()
    .min(MIN_ONLINE_CENTS)
    .max(MAX_MIN_ORDER_CENTS)
    .nullable()
    .default(null)
    .catch(null),
});
export type PaymentAccount = z.infer<typeof paymentAccountSchema>;

export function parsePaymentAccount(
  locationId: string,
  data: Record<string, unknown> | undefined | null,
): PaymentAccount | null {
  if (!data) return null;
  const parsed = paymentAccountSchema.safeParse({ ...data, locationId });
  return parsed.success ? parsed.data : null;
}

/** ¿Se puede cobrar con ella ahora? (La renovación perezosa la marca "Reconectar" si falla.) */
export function isAccountUsable(account: Pick<PaymentAccount, "status"> | null): boolean {
  return account?.status === "active";
}

/**
 * Quién conecta, desconecta y ve la cuenta (D-P3): el admin de ESA ubicación. En la principal, su
 * admin (el dueño lo es); en un punto, sólo su admin por acceso propio, nunca el dueño. Igual que
 * `paymentAccounts` en `firestore.rules` y que las rutas.
 */
export function canManagePaymentAccount(input: {
  locationId: string;
  isOwner: boolean;
  role: LocationRole | null;
}): boolean {
  if (input.role !== "admin") return false;
  return input.locationId === MAIN_LOCATION_ID || !input.isOwner;
}

/** Lo mínimo (productos, sin envío) para pagar al pedir: lo que puso la ubicación o el piso. */
export function orderMinimumCents(account: Pick<PaymentAccount, "minOrderCents"> | null): number {
  return Math.max(MIN_ONLINE_CENTS, account?.minOrderCents ?? 0);
}
