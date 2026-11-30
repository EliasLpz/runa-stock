"use client";

import { ClipboardCheck } from "lucide-react";
import Link from "next/link";
import { orderPendingQty, usePurchaseOrders } from "@/entities/purchase-order";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { usePurchaseAccess } from "@/entities/team";

/**
 * Lo contado en órdenes de compra y sin clasificar (Ajustes 4): no está en el inventario ni se
 * vende, pero se ve aquí para no olvidarlo. Sólo quien recibe en la principal.
 */
export function PendingReviewBanner() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const access = usePurchaseAccess();
  const { orders } = usePurchaseOrders(access.canReceive ? workspaceId : null, false);
  const open = orders
    .filter((order) => order.status !== "closed")
    .map((order) => ({ order, pending: orderPendingQty(order) }))
    .filter((entry) => entry.pending > 0);
  if (open.length === 0) return null;
  const total = open.reduce((sum, entry) => sum + entry.pending, 0);

  return (
    <section className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-card p-3 text-sm">
      <ClipboardCheck className="size-4 shrink-0 text-primary-text" aria-hidden />
      <span className="text-foreground">
        <span className="font-mono">{total}</span> pieza(s) por revisar
      </span>
      <span className="text-muted-foreground">(contadas, todavía no se venden):</span>
      <span className="flex flex-wrap gap-2">
        {open.map(({ order, pending }) => (
          <Link
            key={order.id}
            href={`/${slug}/compras/${order.id}/recibir`}
            className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-foreground hover:underline"
          >
            {order.folio} · {pending}
          </Link>
        ))}
      </span>
    </section>
  );
}
