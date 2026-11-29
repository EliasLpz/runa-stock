"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { NewSalePanel } from "@/widgets/sales";

export function NewSaleScreen() {
  return (
    <ModuleGuard module="sales">
      <NewSalePanel />
    </ModuleGuard>
  );
}
