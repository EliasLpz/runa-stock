"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { DebtorsPanel } from "@/widgets/ledger";

export function LedgerScreen() {
  return (
    <ModuleGuard module="ledger">
      <DebtorsPanel />
    </ModuleGuard>
  );
}
