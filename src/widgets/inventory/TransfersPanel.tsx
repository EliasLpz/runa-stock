"use client";

import { Pencil, Send, Warehouse } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBranches } from "@/entities/branch";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useTransferAccess } from "@/entities/team";
import { TRANSFER_STATUS_LABELS, TRANSFER_STATUSES, useTransfers } from "@/entities/transfer";
import { RemisionButton, SendDraftButton } from "@/features/transfers";
import { Button } from "@/shared/ui/button";
import { FilterSelect, FILTER_ALL } from "@/shared/ui/filter-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Skeleton } from "@/shared/ui/skeleton";
import { TransferTable } from "./TransferTable";

const ALL = FILTER_ALL;

/**
 * Asignaciones de la bodega principal (D-6.1): todas las que salieron a los puntos, con filtro por
 * punto y estado. Se crean desde el inventario seleccionando filas.
 */
export function TransfersPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const access = useTransferAccess();
  const wid = access.canViewAll ? workspaceId : null;
  const { transfers, isLoading, error } = useTransfers(wid, null);
  const { branches } = useBranches(wid);
  const [branchId, setBranchId] = useState(ALL);
  const [status, setStatus] = useState(ALL);

  if (!access.canViewAll) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Las asignaciones se ven desde la bodega principal. En un punto, revisa Existencias.
      </p>
    );
  }

  const rows = transfers
    .filter((transfer) => branchId === ALL || transfer.toLocationId === branchId)
    .filter((transfer) => status === ALL || transfer.status === status);
  const inTransit = transfers.filter((transfer) => transfer.status === "sent").length;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Asignaciones</h1>
          <p className="text-sm text-muted-foreground">
            Lo que sale de la bodega principal a cada punto.{" "}
            {inTransit > 0 && (
              <span className="text-foreground">
                <span className="font-mono">{inTransit}</span> en camino.
              </span>
            )}
          </p>
        </div>
        {access.canAssign && (
          <Button asChild>
            <Link href={`/${slug}/inventario`}>
              <Send />
              Asignar desde el inventario
            </Link>
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <FilterSelect
          label="Punto"
          allLabel="Punto: todos"
          className="sm:w-52"
          value={branchId}
          onChange={setBranchId}
          options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
        />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Estado">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Estado: todos</SelectItem>
            {TRANSFER_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {TRANSFER_STATUS_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && <p className="text-sm text-destructive">No se pudieron cargar las asignaciones.</p>}
      {isLoading && <Skeleton className="h-40 w-full" />}
      {!isLoading && rows.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <Warehouse className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {transfers.length === 0
              ? "Todavía no asignas nada: selecciona filas en el inventario y elige “Asignar a punto”."
              : "Nada coincide con los filtros."}
          </p>
        </div>
      )}
      {rows.length > 0 && (
        <TransferTable
          transfers={rows}
          hrefOf={(transfer) => `/${slug}/asignaciones/${transfer.id}`}
          renderActions={(transfer) =>
            transfer.status === "draft" && access.canAssign ? (
              <>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/${slug}/asignaciones/${transfer.id}`}>
                    <Pencil />
                    Revisar
                  </Link>
                </Button>
                <SendDraftButton workspaceId={workspaceId} transfer={transfer} />
              </>
            ) : transfer.status !== "draft" && transfer.status !== "cancelled" ? (
              <RemisionButton transfer={transfer} from="Bodega principal" />
            ) : null
          }
        />
      )}
    </div>
  );
}
