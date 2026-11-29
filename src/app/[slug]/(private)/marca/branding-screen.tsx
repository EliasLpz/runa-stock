"use client";

import { ModuleGuard, SettingsTabs } from "@/widgets/app-layout";
import { BrandingPanel } from "@/widgets/branding";

export function BrandingScreen() {
  return (
    <ModuleGuard module="settings">
      <div className="flex flex-col gap-6">
        <SettingsTabs />
        <BrandingPanel />
      </div>
    </ModuleGuard>
  );
}
