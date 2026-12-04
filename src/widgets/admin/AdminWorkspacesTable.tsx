"use client";

import { Loader2, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  DeleteWorkspaceDialog,
  fetchWorkspacesUsage,
  formatBytes,
  idleDays,
  idleLabel,
  INACTIVE_DAYS,
  WorkspaceStatusActions,
  type InactiveDays,
  type WorkspaceUsage,
} from "@/features/admin";
import { CampaignLimitEditor } from "@/features/campaigns";
import { WorkspaceFlagsDialog } from "@/features/feature-flags";
import { ExportWorkspaceButton } from "@/features/workspace-export";
import { AdminIdentityDialog } from "@/features/workspace-identity";
import {
  useAllWorkspaces,
  WORKSPACE_STATUS_LABELS,
  WORKSPACE_STATUSES,
  type WorkspaceStatus,
} from "@/entities/workspace";
import { isPlatformAdmin, useAllUserProfiles } from "@/entities/user";
import { usePagination } from "@/shared/hooks/usePagination";
import { matchesSearch } from "@/shared/lib/text";
import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { PaginationBar } from "@/shared/ui/pagination-bar";
import { SearchInput } from "@/shared/ui/search-input";
import { Skeleton } from "@/shared/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";

type Filter = WorkspaceStatus | "all";

const STATUS_BADGE: Record<WorkspaceStatus, "default" | "secondary" | "destructive" | "outline"> = {
  pending: "secondary",
  active: "outline",
  suspended: "destructive",
};

const dateFormatter = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" });

/** Bodegas de la plataforma con filtro por estado; empieza en "En revisión", que es lo que pide
 * acción. La búsqueda encuentra por nombre, usuario o la cuenta del dueño, y mira en todos los
 * estados cuando el filtro es "Todas". */
export function AdminWorkspacesTable() {
  const { workspaces, isLoading, error } = useAllWorkspaces();
  const { profiles } = useAllUserProfiles();
  const [filter, setFilter] = useState<Filter>("pending");
  const [search, setSearch] = useState("");
  // Actividad y uso estimado (4-dic-2026): se calcula en el servidor al abrir y con "Actualizar".
  const [usage, setUsage] = useState<Map<string, WorkspaceUsage> | null>(null);
  const [usageState, setUsageState] = useState<"loading" | "ready" | "error">("loading");
  const [usageAt, setUsageAt] = useState(0);
  const [inactive, setInactive] = useState<InactiveDays | null>(null);
  const loadUsage = useCallback(() => {
    setUsageState("loading");
    fetchWorkspacesUsage()
      .then((rows) => {
        setUsage(new Map(rows.map((row) => [row.workspaceId, row])));
        setUsageAt(Date.now());
        setUsageState("ready");
      })
      .catch(() => setUsageState("error"));
  }, []);
  useEffect(() => {
    let alive = true;
    fetchWorkspacesUsage()
      .then((rows) => {
        if (!alive) return;
        setUsage(new Map(rows.map((row) => [row.workspaceId, row])));
        setUsageAt(Date.now());
        setUsageState("ready");
      })
      .catch(() => alive && setUsageState("error"));
    return () => {
      alive = false;
    };
  }, []);
  const owners = new Map(profiles.map((profile) => [profile.uid, profile]));
  const counts = Object.fromEntries(
    WORKSPACE_STATUSES.map((status) => [
      status,
      workspaces.filter((workspace) => workspace.status === status).length,
    ]),
  ) as Record<WorkspaceStatus, number>;
  const visible = (
    filter === "all" ? workspaces : workspaces.filter((workspace) => workspace.status === filter)
  ).filter((workspace) => {
    if (inactive !== null) {
      const row = usage?.get(workspace.workspaceId);
      if (!row || idleDays(row, workspace.createdAt, usageAt) < inactive) return false;
    }
    const owner = owners.get(workspace.ownerId);
    return matchesSearch(search, [
      workspace.name,
      workspace.username,
      owner?.displayName,
      owner?.email,
    ]);
  });
  const pagination = usePagination(visible, undefined, `${filter}|${search}|${inactive}`);

  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (error) {
    return <p className="text-sm text-destructive">No se pudieron cargar las bodegas.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Nombre, usuario o correo del dueño"
        label="Buscar bodega"
      />
      <div role="tablist" aria-label="Filtrar por estado" className="flex flex-wrap gap-1.5">
        {(["pending", "active", "suspended", "all"] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={filter === option}
            onClick={() => setFilter(option)}
            className={cn(
              "rounded-full border border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground",
              filter === option && "border-primary bg-primary/10 text-primary-text",
            )}
          >
            {option === "all" ? "Todas" : WORKSPACE_STATUS_LABELS[option]}{" "}
            <span className="font-mono">
              {option === "all" ? workspaces.length : counts[option]}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted-foreground">Sin actividad:</span>
        {([null, ...INACTIVE_DAYS] as const).map((days) => (
          <button
            key={days ?? "all"}
            type="button"
            aria-pressed={inactive === days}
            disabled={usageState !== "ready"}
            onClick={() => setInactive(days)}
            className={cn(
              "rounded-full border border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50",
              inactive === days && "border-primary bg-primary/10 text-primary-text",
            )}
          >
            {days === null ? "Cualquiera" : `+${days} días`}
          </button>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto"
          onClick={loadUsage}
          disabled={usageState === "loading"}
        >
          {usageState === "loading" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          Actualizar uso
        </Button>
      </div>
      {usageState === "error" && (
        <p className="text-xs text-destructive">No se pudo calcular la actividad y el uso.</p>
      )}

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {search ? "Ninguna bodega coincide con la búsqueda." : "No hay bodegas en este estado."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Bodega</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="hidden md:table-cell">Alta</TableHead>
                <TableHead>Actividad y uso</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagination.pageItems.map((workspace) => (
                <TableRow key={workspace.workspaceId}>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium text-foreground uppercase">
                        {workspace.name}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        /{workspace.username}
                      </span>
                      {workspace.suspendedReason && (
                        <span className="text-xs text-muted-foreground">
                          Motivo: {workspace.suspendedReason}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_BADGE[workspace.status]}>
                      {WORKSPACE_STATUS_LABELS[workspace.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs text-muted-foreground md:table-cell">
                    {dateFormatter.format(workspace.createdAt)}
                  </TableCell>
                  <TableCell>
                    <UsageCell
                      usage={usage?.get(workspace.workspaceId) ?? null}
                      createdAt={workspace.createdAt}
                      now={usageAt}
                      loading={usageState === "loading" && usage === null}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <AdminIdentityDialog workspace={workspace} />
                      <WorkspaceFlagsDialog workspace={workspace} />
                      <CampaignLimitEditor
                        workspaceId={workspace.workspaceId}
                        limit={workspace.campaignMonthlyLimit}
                      />
                      <ExportWorkspaceButton
                        workspaceId={workspace.workspaceId}
                        slug={workspace.username}
                        label="Exportar"
                        variant="ghost"
                        size="sm"
                      />
                      <WorkspaceStatusActions workspace={workspace} />
                      {!isPlatformAdmin(owners.get(workspace.ownerId)) && (
                        <DeleteWorkspaceDialog workspace={workspace} />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <PaginationBar {...pagination} onPageChange={pagination.setPage} />
    </div>
  );
}

/** Última actividad (en rojo desde 90 días) y lo que pesa la bodega. */
function UsageCell({
  usage,
  createdAt,
  now,
  loading,
}: {
  usage: WorkspaceUsage | null;
  createdAt: number;
  now: number;
  loading: boolean;
}) {
  if (loading) return <Skeleton className="h-8 w-32" />;
  if (!usage) return <span className="text-xs text-muted-foreground">—</span>;
  const idle = idleDays(usage, createdAt, now) >= 90;
  return (
    <div className="flex flex-col gap-0.5 text-xs">
      <span className={idle ? "font-medium text-destructive" : "text-foreground"}>
        {idleLabel(usage, now)}
      </span>
      <span className="text-muted-foreground">
        <span className="font-mono">{usage.products}</span> productos ·{" "}
        <span className="font-mono">{usage.sales}</span> ventas ·{" "}
        <span className="font-mono">{usage.movements}</span> movimientos
      </span>
      <span className="text-muted-foreground">
        {usage.storageBytes !== null && (
          <>
            <span className="font-mono">{formatBytes(usage.storageBytes)}</span> en fotos ·{" "}
          </>
        )}
        <span className="font-mono">{usage.emailsThisMonth}</span> correos este mes
      </span>
    </div>
  );
}
