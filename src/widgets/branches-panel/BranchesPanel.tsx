"use client";

import { Pencil, Phone, Plus, Store, User } from "lucide-react";
import { BranchFormDialog, BranchStatusActions } from "@/features/branches";
import {
  BRANCH_STATUS_LABELS,
  PAYMENT_MODE_LABELS,
  useBranches,
  type Branch,
} from "@/entities/branch";
import { useActiveLocation } from "@/entities/location";
import { useCurrentWorkspaceId } from "@/entities/session";
import { canWriteModule } from "@/entities/team";
import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";

function BranchCard({
  branch,
  workspaceId,
  canWrite,
}: {
  branch: Branch;
  workspaceId: string;
  canWrite: boolean;
}) {
  return (
    <li
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border bg-card p-4",
        branch.status === "archived" && "opacity-70",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate font-medium text-foreground">{branch.name}</span>
          <span className="text-xs text-muted-foreground">
            {PAYMENT_MODE_LABELS[branch.defaultPaymentMode]}
          </span>
        </div>
        <Badge
          variant={
            branch.status === "active"
              ? "outline"
              : branch.status === "suspended"
                ? "destructive"
                : "secondary"
          }
        >
          {BRANCH_STATUS_LABELS[branch.status]}
        </Badge>
      </div>
      {(branch.contactName || branch.phone) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {branch.contactName && (
            <span className="flex items-center gap-1">
              <User className="size-3.5" aria-hidden />
              {branch.contactName}
            </span>
          )}
          {branch.phone && (
            <a
              href={`tel:${branch.phone}`}
              className="flex items-center gap-1 font-mono hover:text-foreground"
            >
              <Phone className="size-3.5" aria-hidden />
              {branch.phone}
            </a>
          )}
        </div>
      )}
      {canWrite && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <BranchFormDialog
            workspaceId={workspaceId}
            branch={branch}
            trigger={
              <Button size="sm" variant="outline">
                <Pencil />
                Editar
              </Button>
            }
          />
          <BranchStatusActions workspaceId={workspaceId} branch={branch} />
        </div>
      )}
    </li>
  );
}

/** Puntos de la bodega: alta, edición y estado. Sólo desde la bodega principal (§9.2). */
export function BranchesPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const { locationId, role } = useActiveLocation();
  const canWrite = locationId !== null && canWriteModule("branches", locationId, role);
  const { branches, isLoading, error } = useBranches(workspaceId);
  const visible = branches.filter((branch) => branch.status !== "archived");
  const archived = branches.filter((branch) => branch.status === "archived");

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Puntos</h1>
          <p className="text-sm text-muted-foreground">Los lugares que revenden tu mercancía.</p>
        </div>
        {canWrite && (
          <BranchFormDialog
            workspaceId={workspaceId}
            trigger={
              <Button>
                <Plus />
                Nuevo punto
              </Button>
            }
          />
        )}
      </div>

      {isLoading && <Skeleton className="h-32 w-full" />}
      {error && <p className="text-sm text-destructive">No se pudieron cargar los puntos.</p>}
      {!isLoading && !error && visible.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <Store className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            Todavía no hay puntos. Crea el primero para empezar a asignarle mercancía.
          </p>
        </div>
      )}

      <ul className="grid gap-3 sm:grid-cols-2">
        {visible.map((branch) => (
          <BranchCard
            key={branch.id}
            branch={branch}
            workspaceId={workspaceId}
            canWrite={canWrite}
          />
        ))}
      </ul>

      {archived.length > 0 && (
        <details className="flex flex-col gap-3">
          <summary className="cursor-pointer text-sm text-muted-foreground">
            Archivados (<span className="font-mono">{archived.length}</span>)
          </summary>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {archived.map((branch) => (
              <BranchCard
                key={branch.id}
                branch={branch}
                workspaceId={workspaceId}
                canWrite={canWrite}
              />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
