"use client";

import { useCurrentWorkspaceId } from "@/entities/session";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { ModuleGuard, SettingsTabs } from "@/widgets/app-layout";
import { FulfillmentPanel } from "@/widgets/storefront-settings";

/** Ajustes → Entrega (Fase 18.4): con la bandera de cobro en línea mientras dura el piloto. */
export function FulfillmentScreen() {
  const workspaceId = useCurrentWorkspaceId();
  const { flags } = useWorkspaceFeatureFlags(workspaceId);
  return (
    <ModuleGuard module="storefront">
      <div className="flex flex-col gap-6">
        <SettingsTabs />
        {flags.enableStorefronts && flags.enableOnlinePayments ? (
          <FulfillmentPanel />
        ) : (
          <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
            La entrega a domicilio no está disponible en esta bodega.
          </p>
        )}
      </div>
    </ModuleGuard>
  );
}
