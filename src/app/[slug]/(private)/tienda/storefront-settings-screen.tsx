"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { StorefrontSettingsPanel } from "@/widgets/storefront-settings";

export function StorefrontSettingsScreen() {
  return (
    <ModuleGuard module="settings">
      <StorefrontSettingsPanel />
    </ModuleGuard>
  );
}
