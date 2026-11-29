"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { TeamPanel } from "@/widgets/team-panel";

export function TeamScreen() {
  return (
    <ModuleGuard module="team">
      <TeamPanel />
    </ModuleGuard>
  );
}
