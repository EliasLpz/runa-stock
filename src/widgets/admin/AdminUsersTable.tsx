"use client";

import { UserStatusAction } from "@/features/admin";
import { useCurrentUserId } from "@/entities/session";
import { isPlatformAdmin, useAllUserProfiles, USER_STATUS_LABELS } from "@/entities/user";
import { Badge } from "@/shared/ui/badge";
import { Skeleton } from "@/shared/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";

const dateFormatter = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" });

export function AdminUsersTable() {
  const currentUid = useCurrentUserId();
  const { profiles, isLoading, error } = useAllUserProfiles();
  const sorted = [...profiles].sort((a, b) => b.createdAt - a.createdAt);

  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (error) {
    return <p className="text-sm text-destructive">No se pudieron cargar las cuentas.</p>;
  }

  return (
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
          {sorted.map((profile) => (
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
                <Badge variant={profile.status === "suspended" ? "destructive" : "outline"}>
                  {USER_STATUS_LABELS[profile.status]}
                </Badge>
              </TableCell>
              <TableCell className="hidden font-mono text-xs text-muted-foreground md:table-cell">
                {dateFormatter.format(profile.createdAt)}
              </TableCell>
              <TableCell className="text-right">
                <UserStatusAction profile={profile} currentUid={currentUid} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
