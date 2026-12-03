"use client";

import { useState } from "react";
import { DeleteWorkspaceDialog, WorkspaceStatusActions } from "@/features/admin";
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
    const owner = owners.get(workspace.ownerId);
    return matchesSearch(search, [
      workspace.name,
      workspace.username,
      owner?.displayName,
      owner?.email,
    ]);
  });
  const pagination = usePagination(visible, undefined, `${filter}|${search}`);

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
