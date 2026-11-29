"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { RequestsPanel } from "@/widgets/branch-requests";

export function RequestsScreen() {
  return (
    <ModuleGuard module="requests">
      <RequestsPanel />
    </ModuleGuard>
  );
}
