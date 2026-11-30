"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { InventoryPanel } from "@/widgets/inventory";

export function InventoryScreen() {
  return (
    <ModuleGuard module="inventoryGlobal">
      <InventoryPanel />
    </ModuleGuard>
  );
}
