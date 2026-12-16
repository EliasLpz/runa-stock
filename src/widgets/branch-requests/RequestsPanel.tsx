"use client";

import { Inbox, MessageSquare, PackagePlus, Send, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useUrlAction } from "@/shared/hooks/useUrlAction";
import { useBranches } from "@/entities/branch";
import {
  canFulfill,
  isPending,
  REQUEST_STATUS_LABELS,
  useBranchRequests,
  type BranchRequest,
} from "@/entities/branch-request";
import { CONDITION_LABELS, useLiveUnits, useStock } from "@/entities/inventory";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { useProducts, type Product } from "@/entities/product";
import { usePricingMap, useProductCostMap } from "@/entities/product-pricing";
import {
  useCurrentUserId,
  useCurrentWorkspaceId,
  useCurrentWorkspaceSlug,
  useSessionStore,
} from "@/entities/session";
import { canWriteModule, useInventoryAccess } from "@/entities/team";
import { AnswerRequestDialog, NewRequestDialog } from "@/features/branch-requests";
import { buildDraftLines, TransferDialog } from "@/features/transfers";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { Paginated } from "@/shared/ui/pagination-bar";

function dateTime(ms: number | null) {
  return ms
    ? new Date(ms).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })
    : "—";
}

type Dialog =
  | { kind: "new" }
  | { kind: "answered" | "declined"; request: BranchRequest }
  | { kind: "fulfill"; request: BranchRequest };

function RequestCard({
  request,
  atMain,
  slug,
  actions,
}: {
  request: BranchRequest;
  atMain: boolean;
  slug: string;
  actions: React.ReactNode;
}) {
  const pieces = request.lines.reduce((sum, line) => sum + line.qty, 0);
  const transferHref = request.transferId
    ? atMain
      ? `/${slug}/asignaciones/${request.transferId}`
      : `/${slug}/existencias/asignaciones/${request.transferId}`
    : null;
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="flex items-center gap-2 font-medium text-foreground">
            {request.type === "restock" ? (
              <PackagePlus className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            ) : (
              <MessageSquare className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            )}
            {atMain ? request.branchName : request.type === "restock" ? "Pedido" : "Pregunta"}
          </p>
          <p className="text-xs text-muted-foreground">
            {dateTime(request.createdAt)} · {request.createdByName ?? "—"}
            {request.type === "restock" && (
              <>
                {" "}
                · <span className="font-mono">{pieces}</span> pieza(s)
              </>
            )}
          </p>
        </div>
        <Badge variant={isPending(request) ? "default" : "outline"}>
          {REQUEST_STATUS_LABELS[request.status]}
        </Badge>
      </div>

      {request.lines.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {request.lines.map((line) => (
            <li
              key={`${line.productId}|${line.condition}`}
              className="flex justify-between gap-2 text-foreground"
            >
              <span className="min-w-0 truncate">
                {line.productName}
                {line.condition !== "good" && (
                  <span className="text-muted-foreground">
                    {" "}
                    · {CONDITION_LABELS[line.condition]}
                  </span>
                )}
              </span>
              <span className="font-mono">×{line.qty}</span>
            </li>
          ))}
        </ul>
      )}
      {request.text && (
        <p className="text-sm whitespace-pre-line text-foreground">“{request.text}”</p>
      )}
      {request.answer && (
        <div className="rounded-md bg-muted p-2 text-sm">
          <p className="whitespace-pre-line text-foreground">{request.answer}</p>
          <p className="text-xs text-muted-foreground">
            {request.answeredByName ?? "Bodega"} · {dateTime(request.answeredAt)}
          </p>
        </div>
      )}
      {(transferHref || actions) && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {transferHref && (
            <Button asChild size="sm" variant="ghost">
              <Link href={transferHref}>Ver asignación</Link>
            </Button>
          )}
          {actions}
        </div>
      )}
    </li>
  );
}

/**
 * Solicitudes de los puntos (Fase 11). En un punto: las suyas y "Pedir". En la principal: la
 * bandeja de todos los puntos, para contestar, decir que no o surtir con una asignación (D-11.3).
 */
export function RequestsPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const uid = useCurrentUserId();
  const byName = useSessionStore((state) => state.user?.displayName ?? state.user?.email ?? null);
  const { locationId, role, name } = useActiveLocation();
  const atMain = locationId === MAIN_LOCATION_ID;
  const canWrite = locationId !== null && canWriteModule("requests", locationId, role);
  const { requests, isLoading, error } = useBranchRequests(
    locationId ? workspaceId : null,
    atMain ? null : locationId,
  );
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [dialogKey, setDialogKey] = useState(0);
  // "Pedir surtido" desde Inicio o "Ir a…" (Fase 28): `?accion=nueva` abre el pedido.
  const newAction = useUrlAction("nueva");

  // Para surtir hace falta lo que hay en la principal (sólo quien asigna en la principal).
  const assigner = atMain && canWrite ? workspaceId : null;
  const { products } = useProducts(assigner);
  const { stock } = useStock(assigner, null);
  const { units } = useLiveUnits(assigner);
  const { branches } = useBranches(assigner);
  const { pricing } = usePricingMap(assigner);
  const { seesCosts } = useInventoryAccess();
  const { costs } = useProductCostMap(seesCosts ? assigner : null);
  const productsById = Object.fromEntries(products.map((p) => [p.id, p])) as Record<
    string,
    Product | undefined
  >;

  const open = (next: Dialog) => {
    setDialogKey((key) => key + 1);
    setDialog(next);
  };

  const pendingCount = requests.filter(isPending).length;
  const rows = atMain && filter === "pending" ? requests.filter(isPending) : requests;

  function fulfillSeeds(request: BranchRequest) {
    return buildDraftLines(
      request.lines.map((line) => {
        const serialized = productsById[line.productId]?.serialized === true;
        const unitIds = serialized
          ? units
              .filter(
                (unit) =>
                  unit.productId === line.productId &&
                  unit.condition === line.condition &&
                  unit.locationId === MAIN_LOCATION_ID &&
                  unit.status === "in_stock",
              )
              .slice(0, line.qty)
              .map((unit) => unit.id)
          : [];
        return {
          productId: line.productId,
          condition: line.condition,
          preset: { qty: line.qty, unitIds, priceCents: null },
        };
      }),
      { productsById, stock, units },
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {atMain ? "Surtido de puntos" : "Pedir surtido"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {atMain
              ? "Lo que piden y preguntan los puntos."
              : "Pide mercancía a la bodega o pregunta algo."}{" "}
            {atMain && pendingCount > 0 && (
              <span className="text-foreground">
                <span className="font-mono">{pendingCount}</span> pendiente(s).
              </span>
            )}
          </p>
        </div>
        {!atMain && canWrite && uid && (
          <Button onClick={() => open({ kind: "new" })}>
            <Send />
            Pedir
          </Button>
        )}
      </div>

      {atMain && (
        <Tabs value={filter} onValueChange={(next) => setFilter(next as "pending" | "all")}>
          <TabsList>
            <TabsTrigger value="pending">Pendientes</TabsTrigger>
            <TabsTrigger value="all">Todas</TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : error ? (
        <p className="text-sm text-destructive">No se pudieron cargar las solicitudes.</p>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border p-8 text-center">
          <Inbox className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {atMain
              ? filter === "pending"
                ? "No hay solicitudes pendientes."
                : "Los puntos todavía no han pedido nada."
              : "Todavía no has pedido nada."}
          </p>
        </div>
      ) : (
        <Paginated items={rows} resetKey={filter}>
          {(page) => (
            <ul className="flex flex-col gap-3">
              {page.map((request) => (
                <RequestCard
                  key={request.id}
                  request={request}
                  atMain={atMain}
                  slug={slug}
                  actions={
                    atMain &&
                    canWrite &&
                    (request.status === "open" || request.status === "answered") ? (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => open({ kind: "declined", request })}
                        >
                          <X />
                          No se surte
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => open({ kind: "answered", request })}
                        >
                          <MessageSquare />
                          Contestar
                        </Button>
                        {canFulfill(request) && request.lines.length > 0 && (
                          <Button size="sm" onClick={() => open({ kind: "fulfill", request })}>
                            <Send />
                            Surtir con asignación
                          </Button>
                        )}
                      </>
                    ) : null
                  }
                />
              ))}
            </ul>
          )}
        </Paginated>
      )}

      {(dialog?.kind === "new" || (newAction.requested && !atMain && canWrite)) &&
        workspaceId &&
        locationId &&
        uid && (
          <NewRequestDialog
            key={`new-${dialogKey}`}
            workspaceId={workspaceId}
            branchId={locationId}
            branchName={name ?? "Punto"}
            uid={uid}
            byName={byName}
            open
            onClose={() => {
              setDialog(null);
              if (newAction.requested) newAction.clear();
            }}
          />
        )}
      {(dialog?.kind === "answered" || dialog?.kind === "declined") && workspaceId && (
        <AnswerRequestDialog
          key={`answer-${dialogKey}`}
          workspaceId={workspaceId}
          request={dialog.request}
          mode={dialog.kind}
          byName={byName}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "fulfill" && workspaceId && (
        <TransferDialog
          key={`fulfill-${dialogKey}`}
          workspaceId={workspaceId}
          open
          onClose={() => setDialog(null)}
          branches={branches}
          productsById={productsById}
          directPrices={pricing}
          costs={seesCosts ? costs : undefined}
          initialBranchId={dialog.request.branchId}
          initialNotes={`Solicitud de ${dialog.request.branchName}`}
          requestId={dialog.request.id}
          seeds={fulfillSeeds(dialog.request)}
        />
      )}
    </div>
  );
}
