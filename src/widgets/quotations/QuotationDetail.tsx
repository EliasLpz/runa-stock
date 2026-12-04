"use client";

import {
  ArrowLeft,
  CheckCircle2,
  FileCheck2,
  Info,
  Loader2,
  Pencil,
  RotateCcw,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CustomerContactCard, useCustomerLink } from "@/entities/customer";
import { ConditionBadge } from "@/entities/inventory";
import { usePdfSettings } from "@/entities/pdf-settings";
import { discountLabel, quotationExpired, useQuotation } from "@/entities/quotation";
import { SettlementCard, useSale } from "@/entities/sale";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useSaleAccess } from "@/entities/team";
import { useWorkspace } from "@/entities/workspace";
import { renderMessage } from "@/entities/messaging";
import {
  ShareLinkStatus,
  useMessageTemplate,
  WhatsAppShareButton,
} from "@/features/whatsapp-share";
import {
  addQuotationPayment,
  ApproveQuotationDialog,
  issueQuotation,
  priceSummary,
  QuotationDocActions,
  QuotationEditor,
  RejectQuotationDialog,
  ReopenQuotationDialog,
} from "@/features/quotations";
import {
  OnlineChargeButton,
  PaymentAlertNotice,
  RefundButton,
  RefundLogNote,
  TerminalChargeButton,
  useOnlineChargeAvailable,
} from "@/features/online-payments";
import { useSellData } from "@/features/sales";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { useNow } from "@/shared/hooks/useNow";
import { formatCents } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { MoneySummary } from "@/shared/ui/money-summary";
import { Skeleton } from "@/shared/ui/skeleton";
import { QuotationStatusBadge } from "./QuotationsPanel";

type DialogName = "approve" | "reject" | "reopen";

function dateTime(ms: number | null) {
  return ms
    ? new Date(ms).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })
    : "—";
}

/** Una cotización: líneas, totales, pagos y lo que se puede hacer según su estado y el rol. */
export function QuotationDetail({ quotationId }: { quotationId: string }) {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const router = useRouter();
  const access = useSaleAccess();
  const now = useNow();
  const { isOffline } = useNetworkStatus();
  const { quotation, isLoading } = useQuotation(workspaceId, quotationId);
  const { workspace } = useWorkspace(workspaceId);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [dialogKey, setDialogKey] = useState(0);
  const [issuing, setIssuing] = useState(false);
  const { settings } = usePdfSettings(workspaceId);
  const ownLocation = quotation !== null && access.locationId === quotation.locationId;
  const canReadCustomer = ownLocation ? access.canSell : access.canSeeCost;
  const { customer } = useCustomerLink(
    quotation && canReadCustomer ? workspaceId : null,
    quotation?.locationId ?? "main",
    quotation?.customerId ?? null,
  );
  // El costo de hoy (la cotización no lo congela), sólo en su ubicación y para quien lo ve.
  const { context } = useSellData(ownLocation && !editing);
  // Fase 18: cobro en línea. Aprobada, se cobra sobre su venta (ahí vive el enlace nuevo).
  const canCharge =
    quotation !== null &&
    ownLocation &&
    access.canSell &&
    (quotation.status === "sent" || quotation.status === "approved");
  const onlineAvailable = useOnlineChargeAvailable(
    canCharge ? workspaceId : null,
    quotation?.locationId ?? null,
  );
  const { sale: linkedSale } = useSale(
    canCharge && onlineAvailable && quotation?.status === "approved" ? workspaceId : null,
    quotation?.saleId ?? "",
  );
  // Fase 20: quien cotiza aquí manda con los textos de la ubicación y su enlace.
  const canShare = ownLocation && access.canSell;
  const contactTemplate = useMessageTemplate(
    canShare ? workspaceId : null,
    quotation?.locationId ?? null,
    "contact",
  );

  if (isLoading) return <Skeleton className="h-80 w-full" />;
  if (!quotation) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Esta cotización no existe o no tienes acceso.
      </p>
    );
  }

  const open = (next: DialogName) => {
    setDialogKey((key) => key + 1);
    setDialog(next);
  };
  const business = workspace?.name ?? "Runa Stock";
  const canAct = access.canSell && access.locationId === quotation.locationId;
  const cost = (() => {
    if (!canAct) return null;
    let cents = 0;
    let known = 0;
    let products = 0;
    for (const line of quotation.lines) {
      if (line.kind !== "product" || !line.productId) continue;
      products += 1;
      const unit = context.price(line.productId, line.condition ?? "good").costCents;
      if (unit == null) continue;
      cents += unit * line.qty;
      known += 1;
    }
    return known === 0 ? null : { cents, complete: known === products };
  })();
  const summary = priceSummary({
    subtotalCents: quotation.subtotalCents,
    discountCents: quotation.discountCents,
    discountLabel: discountLabel(quotation),
    totalCents: quotation.totalCents,
    taxPct: quotation.taxPct ?? settings.taxPct,
    cost,
  });
  const back = (
    <Button asChild variant="ghost" size="sm" className="w-fit">
      <Link href={`/${slug}/cotizaciones`}>
        <ArrowLeft />
        Cotizaciones
      </Link>
    </Button>
  );

  if (editing && quotation.status === "draft") {
    return (
      <div className="flex w-full flex-col gap-6">
        {back}
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Editar <span className="font-mono">{quotation.folio}</span>
        </h1>
        <QuotationEditor quotation={quotation} onSaved={() => setEditing(false)} />
        <Button variant="ghost" className="w-fit" onClick={() => setEditing(false)}>
          Salir sin guardar
        </Button>
      </div>
    );
  }

  async function issue() {
    if (!quotation) return;
    setIssuing(true);
    try {
      await issueQuotation(workspaceId, quotation.id);
      toast.success(`${quotation.folio} emitida`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo emitir");
    } finally {
      setIssuing(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-6">
      {back}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-semibold tracking-tight text-foreground">
              {quotation.folio}
            </h1>
            <QuotationStatusBadge quotation={quotation} now={now} />
          </div>
          <p className="text-sm text-muted-foreground">
            {quotation.locationName} · {dateTime(quotation.createdAt)}
          </p>
          {quotation.saleId && (
            <Link
              href={`/${slug}/ventas/${quotation.saleId}`}
              className="text-sm text-primary-text underline-offset-4 hover:underline"
            >
              Venta <span className="font-mono">{quotation.saleFolio}</span>
            </Link>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {canAct && quotation.status === "draft" && (
            <>
              <Button onClick={() => void issue()} disabled={issuing || isOffline}>
                {issuing ? <Loader2 className="animate-spin" /> : <FileCheck2 />}
                Emitir
              </Button>
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil />
                Editar
              </Button>
            </>
          )}
          {ownLocation && (
            <RefundButton
              workspaceId={workspaceId}
              target={
                quotation.status === "approved" && quotation.saleId
                  ? { kind: "sale", id: quotation.saleId }
                  : { kind: "quotation", id: quotation.id }
              }
              locationId={quotation.locationId}
              payments={quotation.payments}
            />
          )}
          {canAct && quotation.status === "sent" && (
            <Button onClick={() => open("approve")}>
              <CheckCircle2 />
              Aprobar
            </Button>
          )}
          <QuotationDocActions quotation={quotation} business={business} canShare={canShare} />
          {canCharge && onlineAvailable && (
            <OnlineChargeButton
              workspaceId={workspaceId}
              target={
                quotation.status === "approved" && quotation.saleId
                  ? { kind: "sale", id: quotation.saleId }
                  : { kind: "quotation", id: quotation.id }
              }
              folio={quotation.folio}
              business={business}
              balanceCents={Math.max(0, quotation.totalCents - quotation.paidCents)}
              checkout={
                quotation.status === "approved"
                  ? (linkedSale?.onlineCheckout ?? quotation.onlineCheckout)
                  : quotation.onlineCheckout
              }
              customerPhone={customer?.phone ?? quotation.customerPhone}
              customerName={customer?.name ?? quotation.customerName}
              locationId={quotation.locationId}
            />
          )}
          {canCharge && (
            <TerminalChargeButton
              workspaceId={workspaceId}
              target={
                quotation.status === "approved" && quotation.saleId
                  ? { kind: "sale", id: quotation.saleId }
                  : { kind: "quotation", id: quotation.id }
              }
              locationId={quotation.locationId}
              balanceCents={Math.max(0, quotation.totalCents - quotation.paidCents)}
              pointCharge={
                quotation.status === "approved"
                  ? (linkedSale?.pointCharge ?? quotation.pointCharge)
                  : quotation.pointCharge
              }
            />
          )}
          {canAct && quotation.status === "sent" && (
            <Button variant="outline" onClick={() => open("reject")}>
              <XCircle />
              Rechazar
            </Button>
          )}
          {canAct &&
            access.canCancel &&
            (quotation.status === "sent" || quotation.status === "rejected") && (
              <Button variant="ghost" onClick={() => open("reopen")}>
                <RotateCcw />
                Descongelar
              </Button>
            )}
        </div>
      </div>
      {!ownLocation && (
        <p className="-mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Info className="size-4 shrink-0 text-primary-text" aria-hidden />
          Sólo consulta: esta cotización la administra {quotation.locationName} desde su panel.
        </p>
      )}
      {canShare && quotation.status !== "draft" && (
        <div className="-mt-3">
          <ShareLinkStatus
            workspaceId={workspaceId}
            kind="quotation"
            docId={quotation.id}
            shareToken={quotation.shareToken}
            log={quotation.shareLog}
            canRevoke={access.canCancel}
          />
        </div>
      )}
      {quotationExpired(quotation, now) && (
        <p className="-mt-3 text-sm text-destructive">
          La vigencia venció el {dateTime(quotation.validUntil)}. Se puede aprobar igual.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {(ownLocation || access.canSeeCost) && (
            <>
              <PaymentAlertNotice alert={quotation.paymentAlert} />
              <RefundLogNote log={quotation.refundLog} />
            </>
          )}
          <CustomerContactCard
            customer={customer}
            fallback={{ name: quotation.customerName, phone: quotation.customerPhone }}
            contact={(name, phone) => (
              <WhatsAppShareButton
                phone={phone}
                label="Contactar por WhatsApp"
                variant="default"
                size="sm"
                className="w-fit"
                text={renderMessage(contactTemplate, {
                  nombre: name,
                  folio: quotation.folio,
                  documento: `tu cotización ${quotation.folio}`,
                  bodega: business,
                })}
                log={
                  canShare
                    ? {
                        workspaceId,
                        kind: "quotation",
                        docId: quotation.id,
                        messageKind: "contact",
                      }
                    : null
                }
              />
            )}
          />

          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-medium text-foreground">Artículos</h2>
            <ul className="flex flex-col gap-2">
              {quotation.lines.map((line) => (
                <li
                  key={line.lineId}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background/50 p-3"
                >
                  <div className="flex min-w-0 flex-col">
                    <span className="font-medium text-foreground">{line.description}</span>
                    <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                      {line.condition ? (
                        <ConditionBadge condition={line.condition} />
                      ) : (
                        "Concepto libre"
                      )}
                      {line.serialized ? " · por serie" : ""}
                    </span>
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
            </ul>
          </section>

          {(quotation.status === "sent" || quotation.status === "approved") && (
            <SettlementCard
              totalCents={quotation.totalCents}
              paidCents={quotation.paidCents}
              payments={quotation.payments}
              canRecord={canAct && !isOffline}
              recordLabel={quotation.status === "sent" ? "Registrar anticipo" : "Registrar un pago"}
              note={
                quotation.status === "sent"
                  ? "El anticipo pasa a la venta al aprobar."
                  : "Se abona también a su venta."
              }
              onRecord={async (cents, method, reference) => {
                await addQuotationPayment(workspaceId, quotation.id, cents, method, reference);
              }}
            />
          )}

          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Creó</dt>
              <dd className="text-foreground">
                {quotation.createdByName ?? "—"} · {dateTime(quotation.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Vigencia</dt>
              <dd className="text-foreground">
                {quotation.validUntil
                  ? `Hasta ${dateTime(quotation.validUntil)}`
                  : `${quotation.validDays} días desde que se emita`}
              </dd>
            </div>
            {quotation.issuedAt && (
              <div>
                <dt className="text-xs text-muted-foreground">Emitió</dt>
                <dd className="text-foreground">
                  {quotation.issuedByName ?? "—"} · {dateTime(quotation.issuedAt)}
                </dd>
              </div>
            )}
            {quotation.approvedAt && (
              <div>
                <dt className="text-xs text-muted-foreground">Aprobó</dt>
                <dd className="text-foreground">
                  {quotation.approvedByName ?? "—"} · {dateTime(quotation.approvedAt)}
                </dd>
              </div>
            )}
            {quotation.rejectedAt && (
              <div>
                <dt className="text-xs text-muted-foreground">Rechazada</dt>
                <dd className="text-foreground">
                  {quotation.rejectedByName ?? "—"} · {dateTime(quotation.rejectedAt)}
                  {quotation.rejectReason ? ` · “${quotation.rejectReason}”` : ""}
                </dd>
              </div>
            )}
          </dl>
          {quotation.terms && (
            <section className="flex flex-col gap-1">
              <h2 className="text-sm font-medium text-foreground">Condiciones</h2>
              <p className="text-sm whitespace-pre-line text-muted-foreground">{quotation.terms}</p>
            </section>
          )}
          {quotation.notes && (
            <p className="text-sm text-foreground">Nota interna: “{quotation.notes}”</p>
          )}
        </div>

        <aside className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 lg:sticky lg:top-20 lg:self-start">
          <h2 className="text-sm font-medium text-foreground">Resumen</h2>
          <MoneySummary {...summary} />
          {quotation.taxPct === null && (
            <p className="text-xs text-muted-foreground">
              El IVA se desglosa con la tasa de hoy: esta cotización es de antes de congelarla.
            </p>
          )}
        </aside>
      </div>

      {dialog === "approve" && (
        <ApproveQuotationDialog
          key={`approve-${dialogKey}`}
          workspaceId={workspaceId}
          quotation={quotation}
          open
          onClose={() => setDialog(null)}
          onApproved={(saleId) => {
            setDialog(null);
            router.push(`/${slug}/ventas/${saleId}`);
          }}
        />
      )}
      <RejectQuotationDialog
        key={`reject-${dialogKey}`}
        workspaceId={workspaceId}
        quotation={quotation}
        open={dialog === "reject"}
        onClose={() => setDialog(null)}
      />
      <ReopenQuotationDialog
        key={`reopen-${dialogKey}`}
        workspaceId={workspaceId}
        quotation={quotation}
        open={dialog === "reopen"}
        onClose={() => setDialog(null)}
      />
    </div>
  );
}
