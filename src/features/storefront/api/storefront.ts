import type {
  FulfillmentChoice,
  FulfillmentInput,
  StorefrontCondition,
  StorefrontInput,
} from "@/entities/storefront";
import { authedFetch } from "@/shared/api/authed-fetch";

export function saveStorefront(workspaceId: string, storefront: StorefrontInput) {
  return authedFetch<{ storefrontId: string }>("/api/storefront", {
    method: "POST",
    body: JSON.stringify({ workspaceId, storefront }),
  });
}

/** Ajustes → Entrega (Fase 18.4). */
export function saveFulfillment(workspaceId: string, fulfillment: FulfillmentInput) {
  return authedFetch<{ storefrontId: string }>("/api/storefront/fulfillment", {
    method: "POST",
    body: JSON.stringify({ workspaceId, fulfillment }),
  });
}

export type StoreOrderInput = {
  workspaceId: string;
  locationId: string;
  /** Lo que escribió el cliente, sin transformar (el servidor lo valida con `ticketInputSchema`). */
  customer: {
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    note: string;
    /** Fase 20 (D-20.9). */
    whatsappOptIn: boolean;
    /** Fase 25 (D-25.3). */
    marketingOptIn: boolean;
  };
  lines: Array<{ productId: string; condition: StorefrontCondition; qty: number }>;
  fulfillment: FulfillmentChoice;
};

/**
 * Pedido por el servidor (Fase 18.4 y 18.5): sin sesión. Devuelve el ticket o, si la ubicación
 * cobra al pedir, el enlace del proveedor.
 */
export async function placeStoreOrder(
  input: StoreOrderInput,
): Promise<{ ticketId: string; checkoutUrl: string | null }> {
  const response = await fetch("/api/storefront/order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    error?: unknown;
    ticketId?: string;
    checkoutUrl?: string | null;
  };
  if (!response.ok || typeof payload.ticketId !== "string") {
    throw new Error(
      typeof payload.error === "string"
        ? payload.error
        : "No se pudo mandar tu pedido. Revisa tu conexión e inténtalo otra vez.",
    );
  }
  return { ticketId: payload.ticketId, checkoutUrl: payload.checkoutUrl ?? null };
}

/** Cuántos productos van al catálogo de Meta y Google y cuántos no (Fase 23). */
export function fetchFeedSummary(input: { workspaceId: string; locationId: string }) {
  return authedFetch<{ isOpen: boolean; included: number; noPrice: number; noImage: number }>(
    "/api/storefront/feed",
    { method: "POST", body: JSON.stringify(input) },
  );
}
