"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { BranchesPanel } from "@/widgets/branches-panel";

export function BranchesScreen() {
  return (
    <ModuleGuard module="branches">
      <BranchesPanel />
    </ModuleGuard>
  );
}
