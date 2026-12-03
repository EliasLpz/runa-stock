"use client";

import { ModuleGuard, SettingsTabs } from "@/widgets/app-layout";
import { MessagesPanel } from "@/widgets/messages";

/** Ajustes → Mensajes (Fase 20): los textos de WhatsApp de la ubicación. */
export function MessagesScreen() {
  return (
    <ModuleGuard module="settings">
      <div className="flex flex-col gap-6">
        <SettingsTabs />
        <MessagesPanel />
      </div>
    </ModuleGuard>
  );
}
