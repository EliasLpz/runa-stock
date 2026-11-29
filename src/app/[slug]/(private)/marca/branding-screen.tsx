"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { BrandingPanel } from "@/widgets/branding";

export function BrandingScreen() {
  return (
    <ModuleGuard module="settings">
      <BrandingPanel />
    </ModuleGuard>
  );
}
