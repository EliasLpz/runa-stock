import type { ReceiveCondition } from "@/entities/inventory";
import { authedFetch } from "@/shared/api/authed-fetch";

export type ReceiveResponse = {
  unitId: string | null;
  receivedQty: number;
  lineQty: number | null;
  warnings: string[];
};

/** Recibe una pieza (o N iguales) por servidor (D-4.4). */
export function receivePiece(input: {
  workspaceId: string;
  orderId: string;
  lineId: string;
  productId: string;
  condition: ReceiveCondition;
  qty: number;
  serial: string | null;
}): Promise<ReceiveResponse> {
  return authedFetch<ReceiveResponse>("/api/inventory/receive", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
