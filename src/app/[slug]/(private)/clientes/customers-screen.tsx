"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { CustomersPanel } from "@/widgets/customers-panel";

export function CustomersScreen() {
  return (
    <ModuleGuard module="customers">
      <CustomersPanel />
    </ModuleGuard>
  );
}
