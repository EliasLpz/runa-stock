"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { PurchaseOrderDetail } from "@/widgets/purchase-orders";

export function PurchaseOrderScreen({ orderId }: { orderId: string }) {
  return (
    <ModuleGuard module="purchaseOrders">
      <PurchaseOrderDetail orderId={orderId} />
    </ModuleGuard>
  );
}
