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

// ------------------------------------------------------------------ terminal (Fase 21)

export type ListedTerminal = {
  id: string;
  label: string;
  operatingMode: string | null;
  storeId: string | null;
  posId: string | null;
};

/** Las terminales de la cuenta conectada y la ligada aquí (sólo el admin de la ubicación). */
export function listTerminals(input: { workspaceId: string; locationId: string }) {
  return authedFetch<{ terminals: ListedTerminal[]; linked: { terminalId: string } | null }>(
    "/api/payments/terminals",
    { method: "POST", body: JSON.stringify({ ...input, action: "list" }) },
  );
}

/** Liga la terminal a la ubicación; la pone en modo punto de venta si hace falta. */
export function linkTerminal(input: {
  workspaceId: string;
  locationId: string;
  terminalId: string;
}) {
  return authedFetch<{ activated: boolean }>("/api/payments/terminals", {
    method: "POST",
    body: JSON.stringify({ ...input, action: "link" }),
  });
}

export function unlinkTerminal(input: { workspaceId: string; locationId: string }) {
  return authedFetch<{ removed: boolean }>("/api/payments/terminals", {
    method: "POST",
    body: JSON.stringify({ ...input, action: "unlink" }),
  });
}

type TerminalTarget = { workspaceId: string; target: { kind: "sale" | "quotation"; id: string } };

/** "Cobrar con terminal": manda el saldo (o un anticipo) a la terminal de la ubicación. */
export function startTerminalCharge(input: TerminalTarget & { amountCents: number | null }) {
  return authedFetch<{ intentId: string; amountCents: number; expiresAt: number }>(
    "/api/payments/terminal",
    { method: "POST", body: JSON.stringify(input) },
  );
}

/** "Revisar": consulta el cobro ahora y lo asienta si ya se pagó. */
export function refreshTerminalCharge(input: TerminalTarget) {
  return authedFetch<{ status: string; outcome: string }>("/api/payments/terminal/refresh", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function cancelTerminalCharge(input: TerminalTarget) {
  return authedFetch<{ status: string; outcome: string }>("/api/payments/terminal/cancel", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** "Reembolsar en Mercado Pago" (Fase 22): todo o parte de un pago, con motivo. */
export function refundProviderPayment(input: {
  workspaceId: string;
  target: { kind: "sale" | "quotation"; id: string };
  reference: string;
  amountCents: number | null;
  reason: string;
}) {
  return authedFetch<{ refundedCents: number; outcome: string }>("/api/payments/refund", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** "Pedir a Mercado Pago" el reporte de liberaciones de los últimos días (Fase 22, D-22.4). */
export function requestSettlementReport(input: {
  workspaceId: string;
  locationId: string;
  days: number;
}) {
  return authedFetch<{ taskId: string; beginDate: number; endDate: number }>(
    "/api/payments/settlements",
    { method: "POST", body: JSON.stringify({ ...input, action: "request" }) },
  );
}

/** "Revisar": si ya está, lo baja y lo guarda (D-22.5). */
export function checkSettlementReport(input: { workspaceId: string; locationId: string }) {
  return authedFetch<{
    status: "processing" | "ready" | "failed";
    rows: number;
    matchedRows: number;
  }>("/api/payments/settlements", {
    method: "POST",
    body: JSON.stringify({ ...input, action: "check" }),
  });
}
