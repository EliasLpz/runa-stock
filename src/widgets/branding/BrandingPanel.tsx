"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import {
  useCurrentUserId,
  useCurrentWorkspaceId,
  useCurrentWorkspaceSlug,
} from "@/entities/session";
import { parseTheme, useWorkspace, workspaceLabelsSchema } from "@/entities/workspace";
import { BrandingForm } from "@/features/branding";
import { ExportWorkspaceButton } from "@/features/workspace-export";
import { IdentityCard } from "@/features/workspace-identity";
import { Skeleton } from "@/shared/ui/skeleton";

/** Marca de toda la bodega (Fase 13): la cambia el dueño o el admin de la principal. */
export function BrandingPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const { locationId, role } = useActiveLocation();
  const { workspace, isLoading } = useWorkspace(workspaceId);
  const slug = useCurrentWorkspaceSlug();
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
    <div className="flex w-full flex-col gap-6">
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
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold text-foreground">Tus datos</h2>
          <p className="max-w-xl text-sm text-muted-foreground">
            Descarga toda la bodega en un archivo: puntos, equipo, directorio, productos,
            existencias, compras, asignaciones, ventas, cotizaciones, pedidos y cuentas. Es tuya y
            la puedes pedir cuando quieras.
          </p>
        </div>
        <ExportWorkspaceButton workspaceId={workspaceId} slug={slug} />
      </section>
    </div>
  );
}
