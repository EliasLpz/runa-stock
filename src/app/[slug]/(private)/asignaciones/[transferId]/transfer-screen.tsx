"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { TransferDetail } from "@/widgets/inventory";

export function TransferScreen({ transferId, backHref }: { transferId: string; backHref: string }) {
  return (
    <ModuleGuard module="assignments">
      <TransferDetail transferId={transferId} backHref={backHref} />
    </ModuleGuard>
  );
}
