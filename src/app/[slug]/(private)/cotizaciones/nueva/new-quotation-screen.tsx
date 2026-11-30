"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { NewQuotationPanel } from "@/widgets/quotations";

export function NewQuotationScreen({ ticketId }: { ticketId: string | null }) {
  return (
    <ModuleGuard module="quotations">
      <NewQuotationPanel ticketId={ticketId} />
    </ModuleGuard>
  );
}
