"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { QuotationsPanel } from "@/widgets/quotations";

export function QuotationsScreen() {
  return (
    <ModuleGuard module="quotations">
      <QuotationsPanel />
    </ModuleGuard>
  );
}
