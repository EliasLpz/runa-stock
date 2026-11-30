"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { CatalogPanel } from "@/widgets/catalog-panel";

export function CatalogScreen() {
  return (
    <ModuleGuard module="catalog">
      <CatalogPanel />
    </ModuleGuard>
  );
}
