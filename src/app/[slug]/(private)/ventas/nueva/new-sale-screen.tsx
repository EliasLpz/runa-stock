"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { NewSalePanel } from "@/widgets/sales";

export function NewSaleScreen({
  ticketId,
  deliverTicket,
}: {
  ticketId: string | null;
  deliverTicket: boolean;
}) {
  return (
    <ModuleGuard module="sales">
      <NewSalePanel ticketId={ticketId} deliverTicket={deliverTicket} />
    </ModuleGuard>
  );
}
