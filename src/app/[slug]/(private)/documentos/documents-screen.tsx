"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { PdfSettingsPanel } from "@/widgets/pdf-settings";

export function DocumentsScreen() {
  return (
    <ModuleGuard module="settings">
      <PdfSettingsPanel />
    </ModuleGuard>
  );
}
