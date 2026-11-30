"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { SalesPanel } from "@/widgets/sales";

export function SalesScreen() {
  return (
    <ModuleGuard module="sales">
      <SalesPanel />
    </ModuleGuard>
  );
}
