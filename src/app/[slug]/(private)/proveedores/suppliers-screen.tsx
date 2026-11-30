"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { SuppliersPanel } from "@/widgets/suppliers-panel";

export function SuppliersScreen() {
  return (
    <ModuleGuard module="suppliers">
      <SuppliersPanel />
    </ModuleGuard>
  );
}
