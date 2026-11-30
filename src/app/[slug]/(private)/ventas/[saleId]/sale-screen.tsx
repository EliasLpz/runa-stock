"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { SaleDetail } from "@/widgets/sales";

export function SaleScreen({ saleId, backHref }: { saleId: string; backHref: string }) {
  return (
    <ModuleGuard module="sales">
      <SaleDetail saleId={saleId} backHref={backHref} />
    </ModuleGuard>
  );
}
