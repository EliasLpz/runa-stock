"use client";

import { MAIN_LOCATION_ID } from "@/entities/location";
import { useModuleAccess } from "@/entities/module-access";
import { ModuleGuard } from "@/widgets/app-layout";
import { MainStockTabs } from "@/widgets/inventory";

/**
 * `/inventario` sigue vivo para enlaces viejos (correos, guía, marcadores), pero desde la Fase 28 es
 * la vista "Todas las ubicaciones" de Existencias (D-28.5).
 */
export function InventoryScreen() {
  const access = useModuleAccess();
  if (
    access.locationId === MAIN_LOCATION_ID &&
    !access.isLoading &&
    access.isOpen("inventoryGlobal")
  ) {
    return <MainStockTabs showAll showOwn={access.isOpen("locationInventory")} />;
  }
  return (
    <ModuleGuard module="inventoryGlobal">
      <MainStockTabs showAll showOwn={false} />
    </ModuleGuard>
  );
}
