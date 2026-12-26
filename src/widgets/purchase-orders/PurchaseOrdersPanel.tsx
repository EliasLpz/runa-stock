"use client";

import { ClipboardList, PackagePlus, Pencil, Plus, ScanLine } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useProducts } from "@/entities/product";
import {
  orderPendingQty,
  PURCHASE_ORDER_STATUS_LABELS,
  usePurchaseOrders,
  type PurchaseOrder,
} from "@/entities/purchase-order";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useSuppliers } from "@/entities/supplier";
import { usePurchaseAccess } from "@/entities/team";
import { ClosePurchaseOrderButton, PurchaseOrderFormDialog } from "@/features/purchase-orders";
import { ACTION_PARAM } from "@/shared/hooks/useUrlAction";
import { formatCents } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { Paginated } from "@/shared/ui/pagination-bar";
import { ScreenHelp } from "@/widgets/guide";

/** Piezas ya en el inventario (clasificadas) contra las esperadas. */
function progress(order: PurchaseOrder): string {
  const received = order.lines.reduce((sum, line) => sum + line.receivedQty, 0);
  const expected = order.lines.reduce((sum, line) => sum + (line.qty ?? 0), 0);
  const boxes = order.lines.filter((line) => line.kind === "bundle").length;
  return boxes > 0 && expected === 0
    ? `${received} piezas`
    : `${received}${expected > 0 ? ` / ${expected}` : ""}${boxes > 0 ? ` + ${boxes} lote${boxes > 1 ? "s" : ""}` : ""}`;
}

const STATUS_VARIANT = { draft: "secondary", receiving: "default", closed: "outline" } as const;

/** Órdenes de compra con estado y avance de recepción. */
export function PurchaseOrdersPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const access = usePurchaseAccess();
  const { orders, isLoading, error } = usePurchaseOrders(workspaceId, access.seesCosts);
  const { suppliers } = useSuppliers(workspaceId);
  const { products } = useProducts(access.canManage ? workspaceId : null);
  const supplierNames = useMemo(
    () => Object.fromEntries(suppliers.map((supplier) => [supplier.id, supplier.name])),
    [suppliers],
  );

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Compras</h1>
          <p className="text-sm text-muted-foreground">
            De una pieza suelta a un lote surtido: al llegar se cuenta y entra al inventario.
          </p>
          <ScreenHelp />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Lo que llegó sin orden también se busca aquí (Fase 28): lleva a Existencias. */}
          {access.seesCosts && (
            <Button asChild variant="outline">
              <Link href={`/${slug}/existencias?${ACTION_PARAM}=entrada`}>
                <PackagePlus />
                Meter sin orden
              </Link>
            </Button>
          )}
          {access.canManage && (
            <PurchaseOrderFormDialog
              workspaceId={workspaceId}
              products={products}
              suppliers={suppliers}
              trigger={
                <Button>
                  <Plus />
                  Nueva orden
                </Button>
              }
            />
          )}
        </div>
      </div>

      {isLoading && <Skeleton className="h-40 w-full" />}
      {error && <p className="text-sm text-destructive">No se pudieron cargar las órdenes.</p>}
      {!isLoading && !error && orders.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <ClipboardList className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            Todavía no hay órdenes de compra.
            {access.canManage ? " Registra la primera compra para empezar a recibir." : ""}
          </p>
        </div>
      )}

      {orders.length > 0 && (
        <Paginated items={orders}>
          {(page) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Proveedor</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">En inventario</TableHead>
                  <TableHead className="text-right">Por revisar</TableHead>
                  {access.seesCosts && <TableHead className="text-right">Pagado</TableHead>}
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell>
                      <Link
                        href={`/${slug}/compras/${order.id}`}
                        className="font-mono font-medium text-foreground hover:underline"
                      >
                        {order.folio}
                      </Link>
                    </TableCell>
                    <TableCell label="Proveedor" className="text-muted-foreground">
                      {order.origin === "entry"
                        ? "Entrada de inventario"
                        : (order.supplierId && supplierNames[order.supplierId]) || "—"}
                    </TableCell>
                    <TableCell label="Fecha" className="font-mono text-muted-foreground">
                      {new Date(order.purchasedAt).toLocaleDateString("es-MX")}
                    </TableCell>
                    <TableCell label="Estado">
                      <Badge variant={STATUS_VARIANT[order.status]}>
                        {PURCHASE_ORDER_STATUS_LABELS[order.status]}
                      </Badge>
                    </TableCell>
                    <TableCell label="En inventario" className="text-right font-mono">
                      {progress(order)}
                    </TableCell>
                    <TableCell label="Por revisar" className="text-right font-mono">
                      {orderPendingQty(order) > 0 ? (
                        <Badge variant="secondary">{orderPendingQty(order)}</Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    {access.seesCosts && (
                      <TableCell label="Pagado" className="text-right font-mono">
                        {formatCents(order.totalPaidCents ?? 0)}
                      </TableCell>
                    )}
                    <TableCell label="Acciones" className="text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5 md:flex-nowrap">
                        {order.status !== "closed" && access.canReceive && (
                          <Button asChild size="sm">
                            <Link href={`/${slug}/compras/${order.id}/recibir`}>
                              <ScanLine />
                              Contar y revisar
                            </Link>
                          </Button>
                        )}
                        {order.status !== "closed" && access.canManage && (
                          <>
                            <PurchaseOrderFormDialog
                              workspaceId={workspaceId}
                              order={order}
                              products={products}
                              suppliers={suppliers}
                              trigger={
                                <Button
                                  size="icon"
                                  variant="outline"
                                  className="size-8"
                                  aria-label={`Editar ${order.folio}`}
                                  title="Editar"
                                >
                                  <Pencil />
                                </Button>
                              }
                            />
                            <ClosePurchaseOrderButton
                              workspaceId={workspaceId}
                              orderId={order.id}
                              folio={order.folio}
                            />
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Paginated>
      )}
    </div>
  );
}
