import type { ManualPaymentMethod, SaleInput } from "@/entities/sale";
import { authedFetch } from "@/shared/api/authed-fetch";

function post<T>(path: string, body: Record<string, unknown>) {
  return authedFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export function createSale(workspaceId: string, sale: SaleInput) {
  return post<{ saleId: string; folio: string; warnings: string[] }>("/api/sales", {
    workspaceId,
    sale,
  });
}

export function cancelSale(workspaceId: string, saleId: string, reason: string) {
  return post<{ status: string }>(`/api/sales/${encodeURIComponent(saleId)}/cancel`, {
    workspaceId,
    reason,
  });
}

export function addSalePayment(
  workspaceId: string,
  saleId: string,
  amountCents: number,
  method: ManualPaymentMethod,
  reference: string | null = null,
) {
  return post<{ paidCents: number }>(`/api/sales/${encodeURIComponent(saleId)}/payments`, {
    workspaceId,
    amountCents,
    method,
    reference,
  });
}
