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
