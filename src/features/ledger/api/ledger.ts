import type { LedgerPaymentMethod } from "@/entities/ledger";
import { authedFetch } from "@/shared/api/authed-fetch";

function post<T>(path: string, body: Record<string, unknown>) {
  return authedFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export function recordBranchPayment(input: {
  workspaceId: string;
  branchId: string;
  amountCents: number;
  method: LedgerPaymentMethod;
  note: string | null;
}) {
  return post<{ entryId: string }>("/api/ledger/payments", input);
}

export function recordBranchAdjustment(input: {
  workspaceId: string;
  branchId: string;
  amountCents: number;
  reason: string;
}) {
  return post<{ entryId: string }>("/api/ledger/adjustments", input);
}
