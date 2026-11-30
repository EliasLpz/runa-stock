"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { NewSalePanel } from "@/widgets/sales";

export function NewSaleScreen({ ticketId }: { ticketId: string | null }) {
  return (
    <ModuleGuard module="sales">
      <NewSalePanel ticketId={ticketId} />
    </ModuleGuard>
  );
}
