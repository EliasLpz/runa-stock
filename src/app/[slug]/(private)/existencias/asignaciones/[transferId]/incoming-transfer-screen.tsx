"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { TransferDetail } from "@/widgets/inventory";

export function IncomingTransferScreen({
  transferId,
  backHref,
}: {
  transferId: string;
  backHref: string;
}) {
  return (
    <ModuleGuard module="locationInventory">
      <TransferDetail transferId={transferId} backHref={backHref} />
    </ModuleGuard>
  );
}
