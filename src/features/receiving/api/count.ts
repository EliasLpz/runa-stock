import type { ReceiveCondition } from "@/entities/inventory";
import { authedFetch } from "@/shared/api/authed-fetch";

type OrderLine = { workspaceId: string; orderId: string; lineId: string; productId: string };

function post<T>(orderId: string, action: string, body: object): Promise<T> {
  return authedFetch<T>(`/api/inventory/purchase-orders/${encodeURIComponent(orderId)}/${action}`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Cuenta lo que llegó (Ajustes 4): `qty` fija el total por revisar; `delta` suma o resta. */
export function countPending(input: OrderLine & ({ qty: number } | { delta: number })) {
  const { orderId, ...body } = input;
  return post<{ pending: number }>(orderId, "count", body);
}

/** Clasifica lo contado: entra al inventario con su condición (las de por unidad, con serie). */
export function classifyPending(
  input: OrderLine & {
    groups: Array<{ condition: ReceiveCondition; qty: number }>;
    units: Array<{ condition: ReceiveCondition; serial: string }>;
  },
) {
  const { orderId, ...body } = input;
  return post<{ unitIds: string[]; classified: number; warnings: string[] }>(
    orderId,
    "classify",
    body,
  );
}

/** Regresa a "por revisar" piezas clasificadas por error. */
export function unclassifyPieces(input: OrderLine & { condition: ReceiveCondition; qty: number }) {
  const { orderId, ...body } = input;
  return post<{ returned: number }>(orderId, "unclassify", body);
}
