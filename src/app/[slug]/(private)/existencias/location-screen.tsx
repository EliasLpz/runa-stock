"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { LocationInventoryPanel } from "@/widgets/inventory";

export function LocationScreen() {
  return (
    <ModuleGuard module="locationInventory">
      <LocationInventoryPanel />
    </ModuleGuard>
  );
}
