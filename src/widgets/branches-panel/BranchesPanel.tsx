"use client";

import { Pencil, Phone, Plus, Store, User } from "lucide-react";
import { useMemo, useState } from "react";
import { BranchFormDialog, BranchStatusActions } from "@/features/branches";
import {
  BRANCH_STATUS_LABELS,
  PAYMENT_MODE_LABELS,
  useBranches,
  type Branch,
} from "@/entities/branch";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { usePaymentStatuses, type PaymentStatus } from "@/entities/payment-details";
import { useManagers, type Person } from "@/entities/person";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { useWorkspaceFeatureFlags } from "@/entities/workspace";
import { canWriteModule } from "@/entities/team";
import { usePagination } from "@/shared/hooks/usePagination";
import { matchesSearch } from "@/shared/lib/text";
import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Label } from "@/shared/ui/label";
import { PaginationBar } from "@/shared/ui/pagination-bar";
import { SearchInput } from "@/shared/ui/search-input";
import { Skeleton } from "@/shared/ui/skeleton";
import { Switch } from "@/shared/ui/switch";

function BranchCard({
  branch,
  manager,
  workspaceId,
  canWrite,
  payment,
}: {
  branch: Branch;
  /** "Sí/no" de cobro (D-P7), sólo para el dueño. */
  payment?: { online: boolean; details: boolean } | null;
  /** Su ficha en el Directorio, cuando se puede leer. */
  manager?: Person;
  workspaceId: string;
  canWrite: boolean;
}) {
  const managerName = manager?.name ?? branch.contactName;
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
          {payment && (payment.online || payment.details) && (
            <span className="flex flex-wrap gap-1">
              {payment.online && <Badge variant="secondary">Cobra en línea</Badge>}
              {payment.details && <Badge variant="outline">Datos de pago</Badge>}
            </span>
          )}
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
      {(managerName || branch.phone) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {managerName && (
            <span className="flex items-center gap-1">
              <User className="size-3.5" aria-hidden />
              {managerName}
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

/**
 * Puntos de la bodega: alta, edición y estado. Sólo desde la bodega principal (§9.2). Con muchos
 * puntos (Ajustes 3) se buscan y se paginan; los archivados van aparte con su interruptor.
 */
export function BranchesPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const { locationId, role } = useActiveLocation();
  const canWrite = locationId !== null && canWriteModule("branches", locationId, role);
  const { branches, isLoading, error } = useBranches(workspaceId);
  // El encargado se lee del Directorio (sólo el admin de la principal lo puede leer): así un cambio
  // de nombre o teléfono en su ficha se ve aquí sin tocar el punto.
  const isMainAdmin = locationId === MAIN_LOCATION_ID && role === "admin";
  const { managers } = useManagers(isMainAdmin ? workspaceId : null);
  const managersById = useMemo(
    () => new Map(managers.map((manager) => [manager.id, manager])),
    [managers],
  );
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  // D-P7: el dueño ve qué punto publica datos de pago o cobra en línea (sólo sí/no). Sólo él puede
  // listar todos los "sí/no": la regla pide acceso a cada ubicación.
  const isOwner = useCurrentUserId() === workspaceId;
  const { flags } = useWorkspaceFeatureFlags(workspaceId);
  const { statuses } = usePaymentStatuses(
    isOwner && (flags.enablePaymentDetails || flags.enableOnlinePayments) ? workspaceId : null,
  );
  const paymentOf = (status: PaymentStatus | undefined) =>
    status
      ? {
          online: flags.enableOnlinePayments && status.onlineEnabled,
          details: flags.enablePaymentDetails && status.enabled,
        }
      : null;

  const archivedCount = branches.filter((branch) => branch.status === "archived").length;
  const filtered = branches.filter((branch) => {
    const manager = branch.managerId ? managersById.get(branch.managerId) : undefined;
    return (
      (branch.status === "archived") === showArchived &&
      matchesSearch(search, [
        branch.name,
        manager?.name ?? branch.contactName,
        branch.phone,
        branch.phone?.replace(/\D/g, ""),
        BRANCH_STATUS_LABELS[branch.status],
      ])
    );
  });
  const pagination = usePagination(filtered);
  const activeCount = branches.length - archivedCount;

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Puntos</h1>
          <p className="text-sm text-muted-foreground">
            Los lugares que revenden tu mercancía
            {activeCount > 0 && (
              <>
                {" "}
                · <span className="font-mono">{activeCount}</span>
              </>
            )}
            .
          </p>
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

      {branches.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={(value) => {
              setSearch(value);
              pagination.setPage(0);
            }}
            placeholder="Nombre, encargado o teléfono"
            label="Buscar punto"
          />
          {(archivedCount > 0 || showArchived) && (
            <div className="flex items-center gap-2">
              <Switch
                id="branches-archived"
                checked={showArchived}
                onCheckedChange={(checked) => {
                  setShowArchived(checked);
                  pagination.setPage(0);
                }}
              />
              <Label htmlFor="branches-archived" className="text-sm">
                Archivados (<span className="font-mono">{archivedCount}</span>)
              </Label>
            </div>
          )}
        </div>
      )}

      {isLoading && <Skeleton className="h-32 w-full" />}
      {error && <p className="text-sm text-destructive">No se pudieron cargar los puntos.</p>}
      {!isLoading && !error && filtered.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <Store className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {branches.length === 0
              ? "Todavía no hay puntos. Crea el primero para empezar a asignarle mercancía."
              : showArchived && archivedCount === 0
                ? "No hay puntos archivados."
                : "Ningún punto con esa búsqueda."}
          </p>
        </div>
      )}

      <ul className="grid gap-3 sm:grid-cols-2">
        {pagination.pageItems.map((branch) => (
          <BranchCard
            key={branch.id}
            branch={branch}
            manager={branch.managerId ? managersById.get(branch.managerId) : undefined}
            workspaceId={workspaceId}
            canWrite={canWrite}
            payment={paymentOf(statuses[branch.id])}
          />
        ))}
      </ul>
      <PaginationBar
        page={pagination.page}
        pageCount={pagination.pageCount}
        pageSize={pagination.pageSize}
        total={pagination.total}
        onPageChange={pagination.setPage}
      />
    </div>
  );
}
