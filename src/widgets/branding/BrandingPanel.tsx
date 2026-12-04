"use client";

import { devHostsFor, useWorkspaceDomains } from "@/entities/domain";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import {
  useCurrentUserId,
  useCurrentWorkspaceId,
  useCurrentWorkspaceSlug,
} from "@/entities/session";
import { parseTheme, useWorkspace, workspaceLabelsSchema } from "@/entities/workspace";
import { BrandingForm } from "@/features/branding";
import { ReceiveDefaultCard } from "@/features/receiving";
import { ExportWorkspaceButton } from "@/features/workspace-export";
import { IdentityCard } from "@/features/workspace-identity";
import { Skeleton } from "@/shared/ui/skeleton";

/** Host de la plataforma para enseñar el enlace (`stock.runaforge.app`). */
function platformHost(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_APP_URL ?? "").host || "stock.runaforge.app";
  } catch {
    return "stock.runaforge.app";
  }
}

/** Marca de toda la bodega (Fase 13): la cambia el dueño o el admin de la principal. */
export function BrandingPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const { locationId, role } = useActiveLocation();
  const { workspace, isLoading } = useWorkspace(workspaceId);
  const slug = useCurrentWorkspaceSlug();
  const allowed = locationId === MAIN_LOCATION_ID && role === "admin";
  const isOwner = useCurrentUserId() === workspace?.ownerId;
  // El enlace que la bodega comparte: su dominio propio activo o el de la plataforma.
  const hosts = useWorkspaceDomains(allowed ? workspaceId : null);
  const shareLink = hosts[0] ?? `${platformHost()}/${slug}`;
  // En desarrollo cuentan los dominios de prueba de `NEXT_PUBLIC_DEV_DOMAINS`.
  const hasDomain = hosts.length > 0 || devHostsFor(slug).length > 0;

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
          shareLink={shareLink}
          hasDomain={hasDomain}
        />
      )}
      <ReceiveDefaultCard workspaceId={workspaceId} />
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
