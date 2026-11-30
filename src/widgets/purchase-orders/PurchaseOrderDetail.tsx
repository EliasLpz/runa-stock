"use client";

import { ArrowLeft, Boxes, Package, Pencil, ScanLine, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { productDisplayName, useProducts } from "@/entities/product";
import {
  lineCostCents,
  paidDifferenceCents,
  pendingQty,
  PURCHASE_ORDER_STATUS_LABELS,
  usePurchaseOrder,
} from "@/entities/purchase-order";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useSuppliers } from "@/entities/supplier";
import { usePurchaseAccess } from "@/entities/team";
import {
  CloseBundleButton,
  ClosePurchaseOrderButton,
  PurchaseOrderFormDialog,
} from "@/features/purchase-orders";
import { formatCents } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { OrderInventoryNotice } from "./OrderInventoryNotice";
import { OrderProfitCard } from "./OrderProfitCard";

/** Una orden: encabezado, fotos, líneas con avance y, para el admin, costos y prorrateo. */
export function PurchaseOrderDetail({ orderId }: { orderId: string }) {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const access = usePurchaseAccess();
  const { order, isLoading } = usePurchaseOrder(workspaceId, orderId, access.seesCosts);
  const { suppliers } = useSuppliers(workspaceId);
  const { products } = useProducts(workspaceId);

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!order) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-border bg-card p-8 text-center">
        <p className="text-sm text-muted-foreground">Esta orden no existe o no tienes acceso.</p>
        <Button asChild variant="outline">
          <Link href={`/${slug}/compras`}>Volver a compras</Link>
        </Button>
      </div>
    );
  }

  const supplier = suppliers.find((candidate) => candidate.id === order.supplierId);
  const productsById = Object.fromEntries(products.map((product) => [product.id, product]));
  const open = order.status !== "closed";
  const difference = access.seesCosts ? paidDifferenceCents(order) : 0;

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/${slug}/compras`}>
            <ArrowLeft />
            Compras
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {open && access.canReceive && (
            <Button asChild size="sm">
              <Link href={`/${slug}/compras/${order.id}/recibir`}>
                <ScanLine />
                Contar y revisar
              </Link>
            </Button>
          )}
          {open && access.canManage && (
            <>
              <PurchaseOrderFormDialog
                workspaceId={workspaceId}
                order={order}
                products={products}
                suppliers={suppliers}
                trigger={
                  <Button size="sm" variant="outline">
                    <Pencil />
                    Editar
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
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-mono text-2xl font-semibold tracking-tight text-foreground">
            {order.folio}
          </h1>
          <Badge variant={order.status === "closed" ? "outline" : "default"}>
            {PURCHASE_ORDER_STATUS_LABELS[order.status]}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {supplier?.name ?? "Sin proveedor"} ·{" "}
          <span className="font-mono">
            {new Date(order.purchasedAt).toLocaleDateString("es-MX")}
          </span>
          {access.seesCosts && (
            <>
              {" "}
              · Pagado{" "}
              <span className="font-mono text-foreground">
                {formatCents(order.totalPaidCents ?? 0)}
              </span>
            </>
          )}
        </p>
        {difference !== 0 && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <TriangleAlert className="size-3.5" aria-hidden />
            Lo pagado no cuadra con las líneas por{" "}
            <span className="font-mono">{formatCents(Math.abs(difference))}</span>.
          </p>
        )}
        {order.notes && (
          <p className="text-sm whitespace-pre-line text-muted-foreground">{order.notes}</p>
        )}
      </div>

      <OrderInventoryNotice order={order} showsCosts={access.seesCosts} />

      {access.seesCosts && order.status !== "draft" && (
        <OrderProfitCard workspaceId={workspaceId} orderId={order.id} />
      )}

      {order.photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {order.photos.map((url) => (
            <li key={url} className="aspect-square overflow-hidden rounded-lg border border-border">
              <a href={url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- URL de Storage con token */}
                <img src={url} alt="Foto de la compra" className="size-full object-cover" />
              </a>
            </li>
          ))}
        </ul>
      )}

      <ul className="flex flex-col gap-2">
        {order.lines.map((line) => {
          const product = line.productId ? productsById[line.productId] : undefined;
          const toReview = pendingQty(line);
          const complete =
            line.kind === "item" && line.qty !== null && line.receivedQty >= line.qty;
          return (
            <li
              key={line.lineId}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-3">
                {line.kind === "bundle" ? (
                  <Boxes className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
                ) : (
                  <Package className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate font-medium text-foreground">
                    {product ? productDisplayName(product) : line.label}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {line.kind === "bundle"
                      ? "Lote surtido"
                      : product?.serialized
                        ? "Por unidad"
                        : "Por cantidad"}
                    {access.seesCosts && (
                      <>
                        {" · "}
                        <span className="font-mono">
                          {line.kind === "bundle"
                            ? `Total ${formatCents(lineCostCents(line))}`
                            : `${formatCents(line.unitCostCents ?? 0)} c/u`}
                        </span>
                      </>
                    )}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <span className="text-sm text-muted-foreground">
                  <span className="font-mono text-foreground">{line.receivedQty}</span> en
                  inventario
                  {line.qty !== null && (
                    <>
                      {" "}
                      de <span className="font-mono text-foreground">{line.qty}</span>
                    </>
                  )}
                </span>
                {toReview > 0 && (
                  <Badge variant="secondary">
                    <span className="font-mono">{toReview}</span> por revisar
                  </Badge>
                )}
                {complete && <Badge variant="outline">Completa</Badge>}
                {line.kind === "bundle" && (
                  <Badge variant={line.allocation === "allocated" ? "outline" : "secondary"}>
                    {line.allocation === "allocated" ? "Prorrateada" : "Sin prorratear"}
                  </Badge>
                )}
                {line.kind === "bundle" &&
                  open &&
                  access.canManage &&
                  line.receivedQty > 0 &&
                  toReview === 0 &&
                  line.allocation !== "allocated" && (
                    <CloseBundleButton
                      workspaceId={workspaceId}
                      orderId={order.id}
                      lineId={line.lineId}
                      label={line.label}
                      reallocate={line.allocatedAt !== null}
                    />
                  )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
