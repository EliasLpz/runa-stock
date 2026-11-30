"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { BranchStatement } from "@/widgets/ledger";

export function StatementScreen({ branchId, backHref }: { branchId: string; backHref: string }) {
  return (
    <ModuleGuard module="ledger">
      <BranchStatement branchId={branchId} backHref={backHref} />
    </ModuleGuard>
  );
}
