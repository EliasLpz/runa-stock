"use client";

import { DOMAIN_STATUS_LABELS, useDomains, type DomainStatus } from "@/entities/domain";
import { useAllWorkspaces } from "@/entities/workspace";
import { DomainChecklist, DomainForm, DomainStatusActions } from "@/features/admin";
import { Badge } from "@/shared/ui/badge";
import { Skeleton } from "@/shared/ui/skeleton";

const STATUS_BADGE: Record<DomainStatus, "default" | "secondary" | "destructive" | "outline"> = {
  pending: "secondary",
  active: "outline",
  disabled: "destructive",
};

/** Dominios propios por bodega (Fase 14): alta, las tres altas manuales y encendido. */
export function AdminDomainsPanel() {
  const { domains, isLoading, error } = useDomains();
  const { workspaces } = useAllWorkspaces();
  const nameOf = (workspaceId: string) =>
    workspaces.find((workspace) => workspace.workspaceId === workspaceId);

  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (error) return <p className="text-sm text-destructive">No se pudieron cargar los dominios.</p>;

  return (
    <div className="flex flex-col gap-4">
      <DomainForm workspaces={workspaces} domains={domains} />
      <p className="text-xs text-muted-foreground">
        Pasos de cada alta y cómo revertir:{" "}
        <span className="font-mono">docs/RUNBOOK-PRODUCCION.md</span>.
      </p>
      {domains.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Ninguna bodega tiene dominio propio todavía.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {domains.map((domain) => {
            const workspace = nameOf(domain.workspaceId);
            return (
              <li
                key={domain.hostname}
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-medium text-foreground">{domain.hostname}</span>
                    <Badge variant={STATUS_BADGE[domain.status]}>
                      {DOMAIN_STATUS_LABELS[domain.status]}
                    </Badge>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {workspace ? `${workspace.name} · /${workspace.username}` : domain.workspaceId}
                    {domain.note && ` · ${domain.note}`}
                  </span>
                  <DomainChecklist domain={domain} />
                </div>
                <DomainStatusActions domain={domain} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
