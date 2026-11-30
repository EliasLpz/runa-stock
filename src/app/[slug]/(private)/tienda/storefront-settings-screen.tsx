"use client";

import { ModuleGuard, SettingsTabs } from "@/widgets/app-layout";
import { StorefrontSettingsPanel } from "@/widgets/storefront-settings";

export function StorefrontSettingsScreen() {
  return (
    <ModuleGuard module="storefront">
      <div className="flex flex-col gap-6">
        <SettingsTabs />
        <StorefrontSettingsPanel />
      </div>
    </ModuleGuard>
  );
}
