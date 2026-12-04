"use client";

import { useSyncExternalStore } from "react";
import { devHostsFor, useWorkspaceDomains } from "@/entities/domain";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useStorefront } from "@/entities/storefront";
import { canWriteModule } from "@/entities/team";
import { StorefrontSchemeCard } from "@/features/branding";
import { StorefrontSettingsForm } from "@/features/storefront";
import { Skeleton } from "@/shared/ui/skeleton";
import { CatalogFeedCard } from "./CatalogFeedCard";
import { StoreLinks } from "./StoreLinks";

/** Tienda en línea de la ubicación activa: la configuran su admin y ventas (Ajustes 4). */
export function StorefrontSettingsPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const { locationId, role, name } = useActiveLocation();
  const atMain = locationId === MAIN_LOCATION_ID;
  // El esquema es de toda la bodega: lo cambia sólo quien cambia la marca (admin de la principal).
  const canEditScheme = atMain && role === "admin";
  const canEdit = locationId !== null && canWriteModule("storefront", locationId, role);
  const { storefront, isLoading } = useStorefront(canEdit ? workspaceId : null, locationId);
  // Una sola suscripción para los enlaces y para lo que el formulario explica del dominio. En
  // desarrollo se suman los dominios de prueba de `NEXT_PUBLIC_DEV_DOMAINS` (`http://host:puerto`).
  const hosts = useWorkspaceDomains(canEdit ? workspaceId : null);
  const devPort = useSyncExternalStore(subscribeNothing, currentPort, () => "");
  const domainOrigins = [
    ...hosts.map((host) => `https://${host}`),
    ...devHostsFor(slug).map((host) => `http://${host}${devPort ? `:${devPort}` : ""}`),
  ];
  const locationName = atMain ? "Bodega principal" : (name ?? "Punto");

  if (!canEdit || !locationId) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        La tienda la configuran admin y ventas de cada ubicación.
      </p>
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Tienda en línea</h1>
        <p className="text-sm text-muted-foreground">{locationName}</p>
      </div>
      {!isLoading && (
        <StoreLinks
          domainOrigins={domainOrigins}
          workspaceSlug={slug}
          atMain={atMain}
          branchSlug={storefront?.branchSlug ?? null}
          isOpen={storefront ? storefront.isOpen : null}
          domainPath={atMain ? (storefront?.domainPath ?? null) : null}
        />
      )}
      {!isLoading && (
        <CatalogFeedCard
          workspaceId={workspaceId}
          locationId={locationId}
          domainOrigins={domainOrigins}
          branchSlug={storefront?.branchSlug ?? null}
          atMain={atMain}
        />
      )}
      {canEditScheme && <StorefrontSchemeCard workspaceId={workspaceId} />}
      {isLoading ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <StorefrontSettingsForm
          key={`${locationId}-${storefront?.updatedAt ?? 0}`}
          workspaceId={workspaceId}
          workspaceSlug={slug}
          locationId={locationId}
          locationName={locationName}
          atMain={atMain}
          hasDomain={domainOrigins.length > 0}
          storefront={storefront}
        />
      )}
    </div>
  );
}

const subscribeNothing = () => () => {};
const currentPort = () => window.location.port;
