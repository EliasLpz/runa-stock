import type { ManualPaymentMethod } from "@/entities/sale";
import type { QuotationInput } from "@/entities/quotation";
import { authedFetch } from "@/shared/api/authed-fetch";

function post<T>(path: string, body: Record<string, unknown>) {
  return authedFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
}

const path = (quotationId: string, action = "") =>
  `/api/quotations/${encodeURIComponent(quotationId)}${action ? `/${action}` : ""}`;

/** Crea (`quotationId` null) o guarda un borrador. */
export function saveQuotation(
  workspaceId: string,
  quotationId: string | null,
  quotation: QuotationInput,
) {
  return post<{ quotationId: string; folio: string }>(
    quotationId ? path(quotationId) : "/api/quotations",
    { workspaceId, quotation },
  );
}

export function issueQuotation(workspaceId: string, quotationId: string) {
  return post<{ status: string }>(path(quotationId, "issue"), { workspaceId });
}

export function rejectQuotation(workspaceId: string, quotationId: string, reason: string | null) {
  return post<{ status: string }>(path(quotationId, "reject"), { workspaceId, reason });
}

export function reopenQuotation(workspaceId: string, quotationId: string) {
  return post<{ status: string }>(path(quotationId, "reopen"), { workspaceId });
}

export function addQuotationPayment(
  workspaceId: string,
  quotationId: string,
  amountCents: number,
  method: ManualPaymentMethod,
  reference: string | null = null,
) {
  return post<{ paidCents: number }>(path(quotationId, "payments"), {
    workspaceId,
    amountCents,
    method,
    reference,
  });
}

export function approveQuotation(
  workspaceId: string,
  quotationId: string,
  units: Record<string, string[]>,
  deliverTicket = false,
) {
  return post<{ saleId: string; folio: string; warnings: string[] }>(path(quotationId, "approve"), {
    workspaceId,
    units,
    ...(deliverTicket ? { deliverTicket: true } : {}),
  });
}
