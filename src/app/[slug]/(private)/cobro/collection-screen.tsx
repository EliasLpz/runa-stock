"use client";

import { useCurrentWorkspaceId } from "@/entities/session";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { ModuleGuard, SettingsTabs } from "@/widgets/app-layout";
import { PaymentDetailsPanel } from "@/widgets/payment-details";

/** Ajustes → Cobro (Fase 17): misma gente que la tienda (admin y ventas de la ubicación). */
export function CollectionScreen() {
  const workspaceId = useCurrentWorkspaceId();
  const { flags } = useWorkspaceFeatureFlags(workspaceId);
  return (
    <ModuleGuard module="storefront">
      <div className="flex flex-col gap-6">
        <SettingsTabs />
        {flags.enableStorefronts && flags.enablePaymentDetails ? (
          <PaymentDetailsPanel />
        ) : (
          <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
            Los datos de pago no están disponibles en esta bodega.
          </p>
        )}
      </div>
    </ModuleGuard>
  );
}
