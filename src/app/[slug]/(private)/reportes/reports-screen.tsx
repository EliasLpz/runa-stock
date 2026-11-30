"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { ReportsPanel } from "@/widgets/reports";

export function ReportsScreen() {
  return (
    <ModuleGuard module="reports">
      <ReportsPanel />
    </ModuleGuard>
  );
}
