"use client";

import { useSubscription } from "@/shared/hooks/useSubscription";
import { subscribePurchaseOrder, subscribePurchaseOrders } from "../api/purchase-orders";
import type { PurchaseOrder } from "../model/schema";

const EMPTY: PurchaseOrder[] = [];

/** Órdenes de compra. `full` (admin) lee las de costos; si no, el espejo. `null` = no leer. */
export function usePurchaseOrders(workspaceId: string | null, full: boolean) {
  const { data, isLoading, error } = useSubscription(
    workspaceId ? `workspaces/${workspaceId}/purchaseOrders?full=${full}` : null,
    (onChange, onError) => subscribePurchaseOrders(workspaceId ?? "", full, onChange, onError),
    EMPTY,
    "usePurchaseOrders",
  );
  return { orders: data, isLoading, error };
}

export function usePurchaseOrder(workspaceId: string | null, orderId: string, full: boolean) {
  const { data, isLoading, error } = useSubscription<PurchaseOrder | null>(
    workspaceId ? `workspaces/${workspaceId}/purchaseOrders/${orderId}?full=${full}` : null,
    (onChange, onError) =>
      subscribePurchaseOrder(workspaceId ?? "", orderId, full, onChange, onError),
    null,
    "usePurchaseOrder",
  );
  return { order: data, isLoading, error };
}
