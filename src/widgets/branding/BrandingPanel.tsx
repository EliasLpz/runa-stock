"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { parseTheme, useWorkspace, workspaceLabelsSchema } from "@/entities/workspace";
import { BrandingForm } from "@/features/branding";
import { IdentityCard } from "@/features/workspace-identity";
import { Skeleton } from "@/shared/ui/skeleton";

/** Marca de toda la bodega (Fase 13): la cambia el dueño o el admin de la principal. */
export function BrandingPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const { locationId, role } = useActiveLocation();
  const { workspace, isLoading } = useWorkspace(workspaceId);
  const allowed = locationId === MAIN_LOCATION_ID && role === "admin";
  const isOwner = useCurrentUserId() === workspace?.ownerId;

  if (!allowed) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        La marca la cambia el admin de la bodega principal.
      </p>
    );
  }

  const theme = parseTheme(workspace?.theme);
  const parsedLabels = workspaceLabelsSchema.safeParse(workspace?.settings.labels ?? {});
  const labels = parsedLabels.success
    ? parsedLabels.data
    : { branchSingular: null, branchPlural: null };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Marca</h1>
        <p className="text-sm text-muted-foreground">
          El nombre, el enlace, los colores y el logo de tu bodega en el panel y en la tienda en
          línea. Los puntos la heredan.
        </p>
      </div>
      {workspace && isOwner && <IdentityCard workspace={workspace} />}
      {isLoading || !workspace ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <BrandingForm
          key={JSON.stringify([theme, labels])}
          workspaceId={workspaceId}
          businessName={workspace.name}
          theme={theme}
          labels={labels}
        />
      )}
    </div>
  );
}
