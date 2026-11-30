"use client";

import { ModuleGuard, SettingsTabs } from "@/widgets/app-layout";
import { PdfSettingsPanel } from "@/widgets/pdf-settings";

export function DocumentsScreen() {
  return (
    <ModuleGuard module="settings">
      <div className="flex flex-col gap-6">
        <SettingsTabs />
        <PdfSettingsPanel />
      </div>
    </ModuleGuard>
  );
}
