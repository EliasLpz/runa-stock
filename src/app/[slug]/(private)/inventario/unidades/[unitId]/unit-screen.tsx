"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { UnitDetail } from "@/widgets/inventory";

export function UnitScreen({ unitId }: { unitId: string }) {
  return (
    <ModuleGuard module="inventoryGlobal">
      <UnitDetail unitId={unitId} />
    </ModuleGuard>
  );
}
