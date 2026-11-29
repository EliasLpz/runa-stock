"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { QuotationDetail } from "@/widgets/quotations";

export function QuotationScreen({ quotationId }: { quotationId: string }) {
  return (
    <ModuleGuard module="quotations">
      <QuotationDetail quotationId={quotationId} />
    </ModuleGuard>
  );
}
