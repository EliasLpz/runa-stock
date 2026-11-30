"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { DirectoryPanel } from "@/widgets/directory-panel";

export function DirectoryScreen() {
  return (
    <ModuleGuard module="branches">
      <DirectoryPanel />
    </ModuleGuard>
  );
}
