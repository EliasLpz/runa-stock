"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { PurchaseOrdersPanel } from "@/widgets/purchase-orders";

export function PurchasesScreen() {
  return (
    <ModuleGuard module="purchaseOrders">
      <PurchaseOrdersPanel />
    </ModuleGuard>
  );
}
