"use client";

import { ModuleGuard } from "@/widgets/app-layout";
import { TicketsBoard } from "@/widgets/tickets";

export function TicketsScreen() {
  return (
    <ModuleGuard module="tickets">
      <TicketsBoard />
    </ModuleGuard>
  );
}
