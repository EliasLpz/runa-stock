"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { ModuleGuard, SettingsTabs } from "@/widgets/app-layout";
import { LocationContactPanel, PdfSettingsPanel } from "@/widgets/pdf-settings";

/** En la principal, los documentos de la bodega; en un punto, sus datos de contacto (1.1.6). */
export function DocumentsScreen() {
  const { locationId } = useActiveLocation();
  const atBranch = locationId !== null && locationId !== MAIN_LOCATION_ID;
  return (
    <ModuleGuard module="settings">
      <div className="flex flex-col gap-6">
        <SettingsTabs />
        {atBranch ? <LocationContactPanel /> : <PdfSettingsPanel />}
      </div>
    </ModuleGuard>
  );
}
