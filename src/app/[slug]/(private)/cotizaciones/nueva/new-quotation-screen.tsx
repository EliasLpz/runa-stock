"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { NewQuotationPanel } from "@/widgets/quotations";

export function NewQuotationScreen() {
  return (
    <ModuleGuard module="quotations">
      <NewQuotationPanel />
    </ModuleGuard>
  );
}
