"use client";

import { useState } from "react";
import {
  DeleteUserDialog,
  DeleteWorkspaceDialog,
  UserModulesDialog,
  UserStatusAction,
} from "@/features/admin";
import { parseBlockedModules } from "@/entities/module-access";
import { useCurrentUserId } from "@/entities/session";
import {
  isPlatformAdmin,
  useAllUserProfiles,
  USER_STATUS_LABELS,
  type UserProfile,
} from "@/entities/user";
import { useAllWorkspaces } from "@/entities/workspace";
import { usePagination } from "@/shared/hooks/usePagination";
import { matchesSearch } from "@/shared/lib/text";
import { Badge } from "@/shared/ui/badge";
import { PaginationBar } from "@/shared/ui/pagination-bar";
import { SearchInput } from "@/shared/ui/search-input";
import { Skeleton } from "@/shared/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";

const dateFormatter = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" });

export function AdminUsersTable() {
  const currentUid = useCurrentUserId();
  const { profiles, isLoading, error } = useAllUserProfiles();
  const { workspaces } = useAllWorkspaces();
  const owned = new Map(workspaces.map((workspace) => [workspace.ownerId, workspace]));
  const [search, setSearch] = useState("");
  const sorted = [...profiles]
    .filter((profile) =>
      matchesSearch(search, [profile.displayName, profile.username, profile.email]),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  const pagination = usePagination(sorted, undefined, search);

  /** Ni uno mismo ni otro super admin. El dueño de una bodega se elimina con ella. */
  function deleteAction(profile: UserProfile) {
    if (profile.uid === currentUid || isPlatformAdmin(profile)) return null;
    const workspace = owned.get(profile.uid);
    if (workspace) {
      return <DeleteWorkspaceDialog workspace={workspace} confirmWithEmail={profile.email} />;
    }
    return <DeleteUserDialog profile={profile} />;
  }

  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (error) {
    return <p className="text-sm text-destructive">No se pudieron cargar las cuentas.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Nombre, usuario o correo"
        label="Buscar cuenta"
      />
      {sorted.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Ninguna cuenta coincide con la búsqueda.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cuenta</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="hidden md:table-cell">Alta</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagination.pageItems.map((profile) => (
                <TableRow key={profile.uid}>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="flex items-center gap-1.5 font-medium text-foreground">
                        {profile.displayName ?? profile.username}
                        {isPlatformAdmin(profile) && <Badge variant="outline">Super admin</Badge>}
                      </span>
                      <span className="text-xs text-muted-foreground">{profile.email ?? "—"}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={profile.status === "suspended" ? "destructive" : "outline"}>
                        {USER_STATUS_LABELS[profile.status]}
                      </Badge>
                      {/* Fase 19: que no se quede nadie con módulos apagados por olvido. */}
                      {parseBlockedModules(profile.blockedModules).length > 0 && (
                        <Badge variant="secondary">
                          {parseBlockedModules(profile.blockedModules).length} apagados
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs text-muted-foreground md:table-cell">
                    {dateFormatter.format(profile.createdAt)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <UserModulesDialog profile={profile} />
                      <UserStatusAction profile={profile} currentUid={currentUid} />
                      {deleteAction(profile)}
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
