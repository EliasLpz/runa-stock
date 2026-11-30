import type { TransferInput, TransferStatus } from "@/entities/transfer";
import { authedFetch } from "@/shared/api/authed-fetch";

type Warnings = { warnings: string[] };

function post<T>(path: string, body: Record<string, unknown>) {
  return authedFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
}

/** Crea o edita (con `transferId`) una asignación; con `send` la envía al punto. */
export function saveTransfer(input: {
  workspaceId: string;
  transferId: string | null;
  transfer: TransferInput;
  send: boolean;
}) {
  return post<Warnings & { transferId: string; folio: string; status: TransferStatus }>(
    "/api/transfers",
    input,
  );
}

export function receiveTransfer(workspaceId: string, transferId: string) {
  return post<Warnings>(`/api/transfers/${encodeURIComponent(transferId)}/receive`, {
    workspaceId,
  });
}

export function returnTransfer(input: {
  workspaceId: string;
  transferId: string;
  lines: Array<{ lineId: string; qty: number; unitIds: string[] }>;
  reason: string | null;
}) {
  const { transferId, ...body } = input;
  return post<Warnings & { amountCents: number; status: TransferStatus }>(
    `/api/transfers/${encodeURIComponent(transferId)}/return`,
    body,
  );
}

export function cancelTransfer(workspaceId: string, transferId: string) {
  return post<{ ok: true }>(`/api/transfers/${encodeURIComponent(transferId)}/cancel`, {
    workspaceId,
  });
}
