import { z } from "zod";
import { MAIN_LOCATION_ID, type LocationRole } from "@/entities/location";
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
