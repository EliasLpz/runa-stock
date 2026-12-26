"use client";

import { AlertTriangle, ArrowLeft, Wrench } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CONDITION_LABELS,
  isRepairOverdue,
  REPAIR_STATUS_LABELS,
  useRepairs,
  type Repair,
} from "@/entities/inventory";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useInventoryAccess } from "@/entities/team";
import { RepairCostDialog, ReturnRepairDialog } from "@/features/inventory";
import { useNow } from "@/shared/hooks/useNow";
import { formatCents } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import {
  Table,
  TableActionsCell,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { usePagination } from "@/shared/hooks/usePagination";
import { PaginationBar } from "@/shared/ui/pagination-bar";

const DAY_MS = 24 * 60 * 60 * 1000;

function shortDate(ms: number | null) {
  return ms ? new Date(ms).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "—";
}

/**
 * Reparaciones (D-5.3): lo que está con cada técnico, lo vencido y, para el admin, cuánto se ha
 * pagado por técnico. Operaciones las ve sin costo.
 */
export function RepairsPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const access = useInventoryAccess();
  const now = useNow();
  const { repairs, isLoading, error } = useRepairs(
    access.canMove ? workspaceId : null,
    access.seesCosts,
  );
  const [returning, setReturning] = useState<Repair | null>(null);
  const [costing, setCosting] = useState<Repair | null>(null);

  const open = repairs.filter((repair) => repair.status === "sent");
  const closed = repairs.filter((repair) => repair.status !== "sent");
  const overdue = now > 0 ? open.filter((repair) => isRepairOverdue(repair, now)) : [];
  const openPages = usePagination(open);
  const closedPages = usePagination(closed);

  const byTechnician = useMemo(() => {
    const totals = new Map<string, { name: string; count: number; open: number; cents: number }>();
    for (const repair of repairs) {
      const entry = totals.get(repair.supplierId) ?? {
        name: repair.supplierName,
        count: 0,
        open: 0,
        cents: 0,
      };
      entry.count += 1;
      if (repair.status === "sent") entry.open += 1;
      entry.cents += repair.costCents ?? 0;
      totals.set(repair.supplierId, entry);
    }
    return [...totals.values()].sort((a, b) => b.cents - a.cents || b.count - a.count);
  }, [repairs]);

  if (!access.canMove) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Las reparaciones las llevan admin y operaciones de la bodega principal.
      </p>
    );
  }

  function piece(repair: Repair) {
    return repair.unitId ? (
      <Link
        href={`/${slug}/inventario/unidades/${repair.unitId}`}
        className="font-mono text-foreground hover:underline"
      >
        {repair.serial}
      </Link>
    ) : (
      <span className="font-mono text-foreground">× {repair.qty}</span>
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={`/${slug}/existencias`}>
          <ArrowLeft />
          Existencias
        </Link>
      </Button>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Reparaciones</h1>
        <p className="text-sm text-muted-foreground">
          Se mandan desde el inventario; aquí se reciben de vuelta.
        </p>
      </div>

      {overdue.length > 0 && (
        <p className="flex items-center gap-2 rounded-lg bg-muted p-3 text-sm text-foreground">
          <AlertTriangle className="size-4 text-destructive" aria-hidden />
          {overdue.length} reparación(es) vencida(s): pregúntale al técnico.
        </p>
      )}
      {error && <p className="text-sm text-destructive">No se pudieron cargar las reparaciones.</p>}
      {isLoading && <Skeleton className="h-40 w-full" />}

      {!isLoading && (
        <Tabs defaultValue="open">
          <TabsList>
            <TabsTrigger value="open">
              En curso <span className="ml-1 font-mono text-muted-foreground">{open.length}</span>
            </TabsTrigger>
            <TabsTrigger value="closed">Historial</TabsTrigger>
            {access.seesCosts && <TabsTrigger value="technicians">Por técnico</TabsTrigger>}
          </TabsList>

          <TabsContent value="open">
            {open.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
                <Wrench className="size-6 text-muted-foreground" aria-hidden />
                <p className="text-sm text-muted-foreground">No hay nada con los técnicos.</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Folio</TableHead>
                    <TableHead>Pieza</TableHead>
                    <TableHead>Técnico</TableHead>
                    <TableHead>Salió</TableHead>
                    <TableHead>Esperada</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {openPages.pageItems.map((repair) => {
                    const late = now > 0 && isRepairOverdue(repair, now);
                    const days = now > 0 ? Math.floor((now - repair.sentAt) / DAY_MS) : null;
                    return (
                      <TableRow key={repair.id}>
                        <TableCell className="font-mono font-medium text-foreground">
                          {repair.folio}
                        </TableCell>
                        <TableCell label="Pieza">
                          <div className="flex flex-col">
                            <span className="text-foreground">{repair.productName}</span>
                            {piece(repair)}
                          </div>
                        </TableCell>
                        <TableCell label="Técnico" className="text-muted-foreground">
                          {repair.supplierName}
                        </TableCell>
                        <TableCell label="Salió" className="font-mono text-muted-foreground">
                          {shortDate(repair.sentAt)}
                          {days !== null && <span className="ml-1 text-xs">({days} d)</span>}
                        </TableCell>
                        <TableCell label="Esperada">
                          {late ? (
                            <Badge variant="destructive">Vencida · {shortDate(repair.dueAt)}</Badge>
                          ) : (
                            <span className="font-mono text-muted-foreground">
                              {shortDate(repair.dueAt)}
                            </span>
                          )}
                        </TableCell>
                        <TableActionsCell>
                          <Button size="sm" onClick={() => setReturning(repair)}>
                            Recibir
                          </Button>
                        </TableActionsCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
            <PaginationBar {...openPages} onPageChange={openPages.setPage} />
          </TabsContent>

          <TabsContent value="closed">
            {closed.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                Todavía no regresa ninguna reparación.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Folio</TableHead>
                    <TableHead>Pieza</TableHead>
                    <TableHead>Técnico</TableHead>
                    <TableHead>Resultado</TableHead>
                    {access.seesCosts && <TableHead className="text-right">Costo</TableHead>}
                    {access.seesCosts && <TableHead />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {closedPages.pageItems.map((repair) => (
                    <TableRow key={repair.id}>
                      <TableCell className="font-mono font-medium text-foreground">
                        {repair.folio}
                      </TableCell>
                      <TableCell label="Pieza">
                        <div className="flex flex-col">
                          <span className="text-foreground">{repair.productName}</span>
                          {piece(repair)}
                        </div>
                      </TableCell>
                      <TableCell label="Técnico" className="text-muted-foreground">
                        {repair.supplierName}
                      </TableCell>
                      <TableCell label="Resultado">
                        <Badge variant={repair.status === "lost" ? "destructive" : "secondary"}>
                          {REPAIR_STATUS_LABELS[repair.status]}
                          {repair.resultCondition &&
                            ` · ${CONDITION_LABELS[repair.resultCondition]}`}
                        </Badge>
                        <span className="ml-2 font-mono text-xs text-muted-foreground">
                          {shortDate(repair.returnedAt)}
                        </span>
                      </TableCell>
                      {access.seesCosts && (
                        <TableCell label="Costo" className="text-right font-mono">
                          {repair.costCents === null || repair.costCents === undefined ? (
                            <span className="text-muted-foreground">Sin capturar</span>
                          ) : (
                            formatCents(repair.costCents)
                          )}
                        </TableCell>
                      )}
                      {access.seesCosts && (
                        <TableActionsCell>
                          <Button size="sm" variant="ghost" onClick={() => setCosting(repair)}>
                            Costo
                          </Button>
                        </TableActionsCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <PaginationBar {...closedPages} onPageChange={closedPages.setPage} />
          </TabsContent>

          {access.seesCosts && (
            <TabsContent value="technicians">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Técnico</TableHead>
                    <TableHead className="text-right">Reparaciones</TableHead>
                    <TableHead className="text-right">En curso</TableHead>
                    <TableHead className="text-right">Pagado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byTechnician.map((entry) => (
                    <TableRow key={entry.name}>
                      <TableCell className="font-medium text-foreground">{entry.name}</TableCell>
                      <TableCell label="Reparaciones" className="text-right font-mono">
                        {entry.count}
                      </TableCell>
                      <TableCell label="En curso" className="text-right font-mono">
                        {entry.open}
                      </TableCell>
                      <TableCell label="Pagado" className="text-right font-mono">
                        {formatCents(entry.cents)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TabsContent>
          )}
        </Tabs>
      )}

      <ReturnRepairDialog
        key={returning?.id ?? "none"}
        workspaceId={workspaceId}
        repair={returning}
        canSetCost={access.seesCosts}
        onClose={() => setReturning(null)}
      />
      <RepairCostDialog
        key={`cost-${costing?.id ?? "none"}`}
        workspaceId={workspaceId}
        repair={costing}
        onClose={() => setCosting(null)}
      />
    </div>
  );
}
