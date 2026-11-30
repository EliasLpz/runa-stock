"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { ReceivingStation } from "@/widgets/purchase-orders";

export function ReceivingScreen({ orderId }: { orderId: string }) {
  return (
    <ModuleGuard module="purchaseOrders">
      <ReceivingStation orderId={orderId} />
    </ModuleGuard>
  );
}
