import type { CollectAt } from "@/entities/payment";
import { authedFetch } from "@/shared/api/authed-fetch";

/**
 * Pide la URL de autorización del proveedor (Fase 18). `returnTo` es la pantalla actual: el
 * servidor sólo regresa ahí si es la plataforma o un dominio propio de esta bodega.
 */
export function connectPaymentAccount(input: {
  provider: string;
  workspaceId: string;
  locationId: string;
  returnTo: string;
}) {
  return authedFetch<{ url: string }>(`/api/payments/${input.provider}/connect`, {
    method: "POST",
    body: JSON.stringify({
      workspaceId: input.workspaceId,
      locationId: input.locationId,
      returnTo: input.returnTo,
    }),
  });
}

export function disconnectPaymentAccount(input: {
  provider: string;
  workspaceId: string;
  locationId: string;
}) {
  return authedFetch<{ disconnected: boolean }>(`/api/payments/${input.provider}/disconnect`, {
    method: "POST",
    body: JSON.stringify({ workspaceId: input.workspaceId, locationId: input.locationId }),
  });
}

/**
 * "Cobrar en línea" (D-P8): enlace de pago por el saldo de una venta o cotización, o por menos
 * (anticipo, D-P13). Si ya hay uno vigente por ese monto, el servidor regresa el mismo.
 */
export function createOnlineCheckout(input: {
  workspaceId: string;
  target: { kind: "sale" | "quotation"; id: string };
  amountCents: number | null;
}) {
  return authedFetch<{
    intentId: string;
    url: string;
    amountCents: number;
    expiresAt: number;
    reused: boolean;
  }>("/api/payments/checkout", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** "¿Cuándo se cobra?" y OXXO (Fase 18.5): sólo el admin de esa ubicación. */
export function savePaymentSettings(input: {
  workspaceId: string;
  locationId: string;
  collectAt: CollectAt;
  acceptDelayed: boolean;
  minOrderCents: number | null;
}) {
  return authedFetch<{
    collectAt: CollectAt;
    acceptDelayed: boolean;
    minOrderCents: number | null;
  }>("/api/payments/settings", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
