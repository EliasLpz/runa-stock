"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { TransfersPanel } from "@/widgets/inventory";

export function TransfersScreen() {
  return (
    <ModuleGuard module="assignments">
      <TransfersPanel />
    </ModuleGuard>
  );
}
