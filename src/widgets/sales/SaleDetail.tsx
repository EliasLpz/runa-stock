"use client";

import { ArrowLeft, Ban, HandCoins } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CONDITION_LABELS } from "@/entities/inventory";
import {
  PAYMENT_METHOD_LABELS,
  saleBalanceCents,
  SALE_ORIGIN_LABELS,
  SALE_STATUS_LABELS,
  useSale,
} from "@/entities/sale";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useSaleAccess } from "@/entities/team";
import { useWorkspace } from "@/entities/workspace";
import { AddPaymentDialog, CancelSaleDialog, SaleNoteActions } from "@/features/sales";
import { formatCents } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";

function dateTime(ms: number | null) {
  return ms
    ? new Date(ms).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })
    : "—";
}

/** Una venta: líneas, pagos, saldo, nota y lo que se puede hacer según el rol. */
export function SaleDetail({ saleId, backHref }: { saleId: string; backHref: string }) {
  const workspaceId = useCurrentWorkspaceId();
  const access = useSaleAccess();
  const { sale, isLoading } = useSale(workspaceId, saleId);
  const { workspace } = useWorkspace(workspaceId);
  const [dialog, setDialog] = useState<"cancel" | "pay" | null>(null);
  const [dialogKey, setDialogKey] = useState(0);

  if (isLoading) return <Skeleton className="mx-auto h-80 w-full max-w-3xl" />;
  if (!sale) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Esta venta no existe o no tienes acceso.
      </p>
    );
  }

  const balance = saleBalanceCents(sale);
  const open = (next: "cancel" | "pay") => {
    setDialogKey((key) => key + 1);
    setDialog(next);
  };
  const business = workspace?.name ?? "Runa Stock";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={backHref}>
          <ArrowLeft />
          Ventas
        </Link>
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-mono text-2xl font-semibold tracking-tight text-foreground">
            {sale.folio}
          </h1>
          <p className="text-sm text-muted-foreground">
            {sale.locationName} · {SALE_ORIGIN_LABELS[sale.origin]} ·{" "}
            <span className="text-foreground">{sale.customerName ?? "Mostrador"}</span>
          </p>
          {sale.origin === "quotation" && sale.originId && (
            <Link
              href={`${backHref.replace(/\/ventas$/, "/cotizaciones")}/${sale.originId}`}
              className="text-sm text-primary-text underline-offset-4 hover:underline"
            >
              Ver la cotización
            </Link>
          )}
        </div>
        <Badge variant={sale.status === "cancelled" ? "outline" : "secondary"}>
          {sale.status === "cancelled"
            ? SALE_STATUS_LABELS.cancelled
            : balance > 0
              ? `Debe ${formatCents(balance)}`
              : "Pagada"}
        </Badge>
      </div>

      <div className="flex flex-wrap gap-2">
        {sale.status === "completed" && balance > 0 && access.canSell && (
          <Button onClick={() => open("pay")}>
            <HandCoins />
            Abonar
          </Button>
        )}
        <SaleNoteActions sale={sale} business={business} />
        {sale.status === "completed" && access.canCancel && (
          <Button variant="outline" onClick={() => open("cancel")}>
            <Ban />
            Cancelar venta
          </Button>
        )}
      </div>

      <ul className="flex flex-col gap-2">
        {sale.lines.map((line) => (
          <li
            key={line.lineId}
            className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-3"
          >
            <div className="flex min-w-0 flex-col">
              <span className="font-medium text-foreground">{line.productName}</span>
              <span className="text-xs text-muted-foreground">
                {CONDITION_LABELS[line.condition]}
              </span>
              {line.serials.length > 0 && (
                <span className="truncate font-mono text-xs text-muted-foreground">
                  {line.serials.join(", ")}
                </span>
              )}
            </div>
            <div className="flex flex-col items-end">
              <span className="font-mono text-foreground">
                {line.qty} × {formatCents(line.unitPriceCents)}
              </span>
              <span className="font-mono text-sm text-muted-foreground">
                {formatCents(line.qty * line.unitPriceCents)}
              </span>
            </div>
          </li>
        ))}
        {sale.extraLines.map((line) => (
          <li
            key={line.lineId}
            className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-3"
          >
            <span className="min-w-0 font-medium text-foreground">{line.description}</span>
            <div className="flex flex-col items-end">
              <span className="font-mono text-foreground">
                {line.qty} × {formatCents(line.unitPriceCents)}
              </span>
              <span className="font-mono text-sm text-muted-foreground">
                {formatCents(line.qty * line.unitPriceCents)}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-col items-end gap-1 text-sm text-muted-foreground">
        {sale.discountCents > 0 && (
          <span>
            Descuento{sale.discountReason ? ` (${sale.discountReason})` : ""}{" "}
            <span className="font-mono text-foreground">−{formatCents(sale.discountCents)}</span>
          </span>
        )}
        <span>
          Total{" "}
          <span className="font-mono text-lg text-foreground">{formatCents(sale.totalCents)}</span>
        </span>
        <span>
          Pagado <span className="font-mono text-foreground">{formatCents(sale.paidCents)}</span>
        </span>
      </div>

      <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Vendió</dt>
          <dd className="text-foreground">
            {sale.soldByName ?? "—"} · {dateTime(sale.createdAt)}
          </dd>
        </div>
        {sale.status === "cancelled" && (
          <div>
            <dt className="text-xs text-muted-foreground">Cancelada</dt>
            <dd className="text-foreground">
              {sale.cancelledByName ?? "—"} · {dateTime(sale.cancelledAt)}
              {sale.cancelReason ? ` · “${sale.cancelReason}”` : ""}
            </dd>
          </div>
        )}
      </dl>
      {sale.notes && <p className="text-sm text-foreground">“{sale.notes}”</p>}

      {sale.payments.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-foreground">Pagos</h2>
          {sale.payments.map((payment, index) => (
            <div
              key={index}
              className="flex justify-between gap-2 rounded-lg border border-border bg-card p-3 text-sm"
            >
              <span className="text-foreground">
                {PAYMENT_METHOD_LABELS[payment.method]}
                <span className="ml-2 text-xs text-muted-foreground">
                  {dateTime(payment.at)} · {payment.byName ?? "—"}
                </span>
              </span>
              <span className="font-mono text-foreground">{formatCents(payment.amountCents)}</span>
            </div>
          ))}
        </section>
      )}

      <CancelSaleDialog
        key={`cancel-${dialogKey}`}
        workspaceId={workspaceId}
        sale={sale}
        open={dialog === "cancel"}
        onClose={() => setDialog(null)}
      />
      {dialog === "pay" && (
        <AddPaymentDialog
          key={`pay-${dialogKey}`}
          workspaceId={workspaceId}
          sale={sale}
          open
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
