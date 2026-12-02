"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { useCurrentWorkspaceId } from "@/entities/session";
import { DEFAULT_FULFILLMENT, useStorefront } from "@/entities/storefront";
import { canWriteModule } from "@/entities/team";
import { FulfillmentForm } from "@/features/storefront";
import { Skeleton } from "@/shared/ui/skeleton";

/** Ajustes → Entrega (Fase 18.4): cómo entrega la tienda de la ubicación activa. */
export function FulfillmentPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const { locationId, role, name } = useActiveLocation();
  const canEdit = locationId !== null && canWriteModule("storefront", locationId, role);
  const { storefront, isLoading } = useStorefront(canEdit ? workspaceId : null, locationId);
  const placeName = locationId === MAIN_LOCATION_ID ? "Bodega principal" : (name ?? "Punto");

  if (!canEdit || !locationId) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        La entrega la configuran admin y ventas de cada ubicación.
      </p>
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Entrega</h1>
        <p className="text-sm text-muted-foreground">
          {placeName}. Cómo recibe el cliente lo que pide en tu tienda en línea.
        </p>
      </div>
      {isLoading ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <FulfillmentForm
          key={`${locationId}-${storefront?.fulfillment.updatedAt ?? 0}`}
          workspaceId={workspaceId}
          locationId={locationId}
          fulfillment={storefront?.fulfillment ?? DEFAULT_FULFILLMENT}
        />
      )}
    </div>
  );
}
