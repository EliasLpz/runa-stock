"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { RepairsPanel } from "@/widgets/inventory";

export function RepairsScreen() {
  return (
    <ModuleGuard module="repairs">
      <RepairsPanel />
    </ModuleGuard>
  );
}
