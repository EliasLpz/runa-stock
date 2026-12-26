"use client";

import { MAIN_LOCATION_ID } from "@/entities/location";
import { useModuleAccess } from "@/entities/module-access";
import { ModuleGuard } from "@/widgets/app-layout";
import { LocationInventoryPanel, MainStockTabs } from "@/widgets/inventory";

/**
 * Existencias. En un punto, las suyas. En la principal (Fase 28, D-28.5) junta lo que antes era
 * "Inventario" (todas las ubicaciones) y "Existencias" (la principal con precio y tienda): se ve si
 * cualquiera de los dos módulos está abierto, cada vista con el suyo.
 */
export function LocationScreen() {
  const access = useModuleAccess();
  if (access.locationId === MAIN_LOCATION_ID && !access.isLoading) {
    const showAll = access.isOpen("inventoryGlobal");
    const showOwn = access.isOpen("locationInventory");
    if (showAll || showOwn) return <MainStockTabs showAll={showAll} showOwn={showOwn} />;
  }
  return (
    <ModuleGuard module="locationInventory">
      <LocationInventoryPanel />
    </ModuleGuard>
  );
}
