"use client";

import { ArrowLeft, Ban, Info } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CustomerContactCard, useCustomerLink } from "@/entities/customer";
import { ConditionBadge } from "@/entities/inventory";
import { usePdfSettings } from "@/entities/pdf-settings";
import {
  saleBalanceCents,
  SALE_ORIGIN_LABELS,
  SALE_STATUS_LABELS,
  SettlementCard,
  useSale,
  useSaleCost,
  type Sale,
} from "@/entities/sale";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useSaleAccess } from "@/entities/team";
import { useWorkspace } from "@/entities/workspace";
import {
  OnlineChargeButton,
  PaymentAlertNotice,
  RefundButton,
  RefundLogNote,
  TerminalChargeButton,
  useOnlineChargeAvailable,
} from "@/features/online-payments";
import { priceSummary } from "@/features/quotations";
import { addSalePayment, CancelSaleDialog, SaleNoteActions } from "@/features/sales";
import {
  ShareLinkStatus,
  useMessageTemplate,
  WhatsAppShareButton,
} from "@/features/whatsapp-share";
import { renderMessage } from "@/entities/messaging";
import { formatCents } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { MoneySummary } from "@/shared/ui/money-summary";
import { Skeleton } from "@/shared/ui/skeleton";

function dateTime(ms: number | null) {
  return ms
    ? new Date(ms).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })
    : "—";
}

/**
 * Lo que costó una venta de un punto: lo que pagó a la bodega por cada pieza (D-7.5). `complete`
 * es falso si alguna pieza se vendió sin asignación detrás (stock en negativo).
 */
function branchCost(sale: Sale): { cents: number; complete: boolean } | null {
  let cents = 0;
  let complete = true;
  for (const line of sale.lines) {
    const consumed = line.consumption.reduce((sum, row) => sum + row.qty, 0);
    cents += line.consumption.reduce((sum, row) => sum + row.qty * row.branchPriceCents, 0);
    if (consumed < line.qty) complete = false;
  }
  return sale.lines.length === 0 ? null : { cents, complete };
}

/**
 * Una venta (Ajustes 8, homologada con el detalle de la cotización de Runa Forge): cliente con su
 * WhatsApp, artículos, liquidación con sus pagos y el resumen a la vista.
 */
export function SaleDetail({ saleId, backHref }: { saleId: string; backHref: string }) {
  const workspaceId = useCurrentWorkspaceId();
  const access = useSaleAccess();
  const { sale, isLoading } = useSale(workspaceId, saleId);
  const { workspace } = useWorkspace(workspaceId);
  const { settings } = usePdfSettings(workspaceId);
  const ownLocation = sale !== null && access.locationId === sale.locationId;
  // El cliente vivo lo leen admin y ventas de su ubicación, y el admin de la principal.
  const canReadCustomer = ownLocation ? access.canSell : access.canSeeCost;
  const { customer } = useCustomerLink(
    sale && canReadCustomer ? workspaceId : null,
    sale?.locationId ?? "main",
    sale?.customerId ?? null,
  );
  const mainCost = useSaleCost(
    access.canSeeCost && sale?.locationId === "main" ? workspaceId : null,
    saleId,
  );
  // Fase 18: cobro en línea con la cuenta de la ubicación de la venta.
  const onlineAvailable = useOnlineChargeAvailable(
    sale && ownLocation && access.canSell ? workspaceId : null,
    sale?.locationId ?? null,
  );
  const [cancelOpen, setCancelOpen] = useState(false);
  const [dialogKey, setDialogKey] = useState(0);
  // Fase 20: quien vende aquí manda con los textos de la ubicación y su enlace a la nota.
  const canShare = ownLocation && access.canSell;
  const contactTemplate = useMessageTemplate(
    canShare ? workspaceId : null,
    sale?.locationId ?? null,
    "contact",
  );

  if (isLoading) return <Skeleton className="h-80 w-full" />;
  if (!sale) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Esta venta no existe o no tienes acceso.
      </p>
    );
  }

  const balance = saleBalanceCents(sale);
  const business = workspace?.name ?? "Runa Stock";
  const subtotalCents =
    sale.lines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0) +
    sale.extraLines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0);
  const cost =
    sale.locationId === "main"
      ? mainCost
        ? { cents: mainCost.totalCostCents, complete: !mainCost.pending }
        : null
      : ownLocation && access.canSell
        ? branchCost(sale)
        : null;
  const summary = priceSummary({
    subtotalCents,
    discountCents: sale.discountCents,
    discountLabel: sale.discountReason ? `Descuento (${sale.discountReason})` : "Descuento",
    totalCents: sale.totalCents,
    taxPct: settings.taxPct,
    cost: sale.status === "cancelled" ? null : cost,
  });
  const canRecord = sale.status === "completed" && ownLocation && access.canSell;

  return (
    <div className="flex w-full flex-col gap-6">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href={backHref}>
          <ArrowLeft />
          Ventas
        </Link>
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-semibold tracking-tight text-foreground">
              {sale.folio}
            </h1>
            <Badge variant={sale.status === "cancelled" ? "outline" : "secondary"}>
              {sale.status === "cancelled"
                ? SALE_STATUS_LABELS.cancelled
                : balance > 0
                  ? `Debe ${formatCents(balance)}`
                  : "Pagada"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {sale.locationName} · {SALE_ORIGIN_LABELS[sale.origin]} · {dateTime(sale.createdAt)}
          </p>
          {!ownLocation && (
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Info className="size-4 shrink-0 text-primary-text" aria-hidden />
              Sólo consulta: esta venta la administra {sale.locationName} desde su panel.
            </p>
          )}
          {sale.origin === "quotation" && sale.originId && (
            <Link
              href={`${backHref.replace(/\/ventas$/, "/cotizaciones")}/${sale.originId}`}
              className="text-sm text-primary-text underline-offset-4 hover:underline"
            >
              Ver la cotización
            </Link>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <SaleNoteActions sale={sale} business={business} canShare={canShare} />
          {canRecord && onlineAvailable && (
            <OnlineChargeButton
              workspaceId={workspaceId}
              target={{ kind: "sale", id: sale.id }}
              folio={sale.folio}
              business={business}
              balanceCents={balance}
              checkout={sale.onlineCheckout}
              customerPhone={customer?.phone ?? sale.customerPhone}
              customerName={customer?.name ?? sale.customerName}
              locationId={sale.locationId}
            />
          )}
          {/* Fase 21: la terminal se ofrece aunque el enlace no (lo decide su propio hook). */}
          {canRecord && (
            <TerminalChargeButton
              workspaceId={workspaceId}
              target={{ kind: "sale", id: sale.id }}
              locationId={sale.locationId}
              balanceCents={balance}
              pointCharge={sale.pointCharge}
            />
          )}
          {/* Fase 22: sólo el admin de la ubicación y sólo pagos de Mercado Pago. */}
          {ownLocation && (
            <RefundButton
              workspaceId={workspaceId}
              target={{ kind: "sale", id: sale.id }}
              locationId={sale.locationId}
              payments={sale.payments}
            />
          )}
          {sale.status === "completed" && access.canCancel && ownLocation && (
            <Button
              variant="outline"
              onClick={() => {
                setDialogKey((key) => key + 1);
                setCancelOpen(true);
              }}
            >
              <Ban />
              Cancelar venta
            </Button>
          )}
        </div>
      </div>

      {canShare && (
        <div className="-mt-3">
          <ShareLinkStatus
            workspaceId={workspaceId}
            kind="sale"
            docId={sale.id}
            shareToken={sale.shareToken}
            log={sale.shareLog}
            canRevoke={access.canCancel}
          />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {(ownLocation || access.canSeeCost) && <PaymentAlertNotice alert={sale.paymentAlert} />}
          {(ownLocation || access.canSeeCost) && <RefundLogNote log={sale.refundLog} />}
          <CustomerContactCard
            customer={customer}
            fallback={{ name: sale.customerName, phone: sale.customerPhone }}
            contact={(name, phone) => (
              <WhatsAppShareButton
                phone={phone}
                label="Contactar por WhatsApp"
                variant="default"
                size="sm"
                className="w-fit"
                text={renderMessage(contactTemplate, {
                  nombre: name,
                  folio: sale.folio,
                  documento: `tu compra ${sale.folio}`,
                  bodega: business,
                })}
                log={
                  canShare
                    ? { workspaceId, kind: "sale", docId: sale.id, messageKind: "contact" }
                    : null
                }
              />
            )}
          />

          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-medium text-foreground">Artículos</h2>
            <ul className="flex flex-col gap-2">
              {sale.lines.map((line) => (
                <li
                  key={line.lineId}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background/50 p-3"
                >
                  <div className="flex min-w-0 flex-col">
                    <span className="font-medium text-foreground">{line.productName}</span>
                    <ConditionBadge condition={line.condition} className="mt-0.5" />
                    {line.serials.length > 0 && (
                      <span className="truncate font-mono text-xs text-muted-foreground">
                        {line.serials.join(", ")}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    <span className="font-mono text-foreground">
                      {formatCents(line.qty * line.unitPriceCents)}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {line.qty} × {formatCents(line.unitPriceCents)}
                    </span>
                  </div>
                </li>
              ))}
              {sale.extraLines.map((line) => (
                <li
                  key={line.lineId}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background/50 p-3"
                >
                  <span className="min-w-0 font-medium text-foreground">{line.description}</span>
                  <div className="flex shrink-0 flex-col items-end">
                    <span className="font-mono text-foreground">
                      {formatCents(line.qty * line.unitPriceCents)}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {line.qty} × {formatCents(line.unitPriceCents)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {sale.status === "cancelled" ? (
            <section className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4 text-sm">
              <h2 className="font-medium text-foreground">Cancelada</h2>
              <p className="text-muted-foreground">
                {sale.cancelledByName ?? "—"} · {dateTime(sale.cancelledAt)}
                {sale.cancelReason ? ` · “${sale.cancelReason}”` : ""}
              </p>
            </section>
          ) : (
            <SettlementCard
              totalCents={sale.totalCents}
              paidCents={sale.paidCents}
              payments={sale.payments}
              canRecord={canRecord}
              onRecord={async (cents, method, reference) => {
                await addSalePayment(workspaceId, sale.id, cents, method, reference);
              }}
            />
          )}

          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Vendió</dt>
              <dd className="text-foreground">
                {sale.soldByName ?? "—"} · {dateTime(sale.createdAt)}
              </dd>
            </div>
            {sale.notes && (
              <div>
                <dt className="text-xs text-muted-foreground">Nota</dt>
                <dd className="text-foreground">“{sale.notes}”</dd>
              </div>
            )}
          </dl>
        </div>

        <aside className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 lg:sticky lg:top-20 lg:self-start">
          <h2 className="text-sm font-medium text-foreground">Resumen</h2>
          <MoneySummary {...summary} />
        </aside>
      </div>

      <CancelSaleDialog
        key={`cancel-${dialogKey}`}
        workspaceId={workspaceId}
        sale={sale}
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
      />
    </div>
  );
}
