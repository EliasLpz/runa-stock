"use client";

import {
  ArrowLeft,
  CheckCircle2,
  FileCheck2,
  HandCoins,
  Loader2,
  Pencil,
  Receipt,
  RotateCcw,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CONDITION_LABELS } from "@/entities/inventory";
import { quotationExpired, useQuotation } from "@/entities/quotation";
import { PAYMENT_METHOD_LABELS } from "@/entities/sale";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useSaleAccess } from "@/entities/team";
import { useWorkspace } from "@/entities/workspace";
import {
  ApproveQuotationDialog,
  issueQuotation,
  QuotationDocActions,
  QuotationEditor,
  QuotationPaymentDialog,
  RejectQuotationDialog,
  ReopenQuotationDialog,
} from "@/features/quotations";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { useNow } from "@/shared/hooks/useNow";
import { formatCents } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { QuotationStatusBadge } from "./QuotationsPanel";

type DialogName = "approve" | "reject" | "reopen" | "pay";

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

  if (isLoading) return <Skeleton className="mx-auto h-80 w-full max-w-3xl" />;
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
  const balance = Math.max(0, quotation.totalCents - quotation.paidCents);
  const canAct = access.canSell && access.locationId === quotation.locationId;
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
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        {back}
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Editar <span className="font-mono">{quotation.folio}</span>
        </h1>
        <QuotationEditor
          quotation={quotation}
          customersHref={`/${slug}/clientes`}
          onSaved={() => setEditing(false)}
        />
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
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      {back}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-mono text-2xl font-semibold tracking-tight text-foreground">
            {quotation.folio}
          </h1>
          <p className="text-sm text-muted-foreground">
            {quotation.locationName} ·{" "}
            <span className="text-foreground">{quotation.customerName ?? "—"}</span>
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
        <QuotationStatusBadge quotation={quotation} now={now} />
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
        {canAct && quotation.status === "sent" && (
          <Button onClick={() => open("approve")}>
            <CheckCircle2 />
            Aprobar
          </Button>
        )}
        {canAct &&
          (quotation.status === "sent" || quotation.status === "approved") &&
          balance > 0 && (
            <Button variant="outline" onClick={() => open("pay")}>
              <HandCoins />
              {quotation.status === "sent" ? "Anticipo" : "Abonar"}
            </Button>
          )}
        <QuotationDocActions quotation={quotation} business={business} />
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
      {quotationExpired(quotation, now) && (
        <p className="text-sm text-destructive">
          La vigencia venció el {dateTime(quotation.validUntil)}. Se puede aprobar igual.
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {quotation.lines.map((line) => (
          <li
            key={line.lineId}
            className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-3"
          >
            <div className="flex min-w-0 flex-col">
              <span className="font-medium text-foreground">{line.description}</span>
              <span className="text-xs text-muted-foreground">
                {line.condition ? CONDITION_LABELS[line.condition] : "Concepto libre"}
                {line.serialized ? " · por serie" : ""}
              </span>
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
      </ul>
      <div className="flex flex-col items-end gap-1 text-sm text-muted-foreground">
        {quotation.discountCents > 0 && (
          <>
            <span>
              Subtotal{" "}
              <span className="font-mono text-foreground">
                {formatCents(quotation.subtotalCents)}
              </span>
            </span>
            <span>
              Descuento{quotation.discountReason ? ` (${quotation.discountReason})` : ""}{" "}
              <span className="font-mono text-foreground">
                −{formatCents(quotation.discountCents)}
              </span>
            </span>
          </>
        )}
        <span>
          Total{" "}
          <span className="font-mono text-lg text-foreground">
            {formatCents(quotation.totalCents)}
          </span>
        </span>
        {quotation.paidCents > 0 && (
          <span>
            Pagado{" "}
            <span className="font-mono text-foreground">{formatCents(quotation.paidCents)}</span>
          </span>
        )}
      </div>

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

      {quotation.payments.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Receipt className="size-4" aria-hidden />
            Pagos
          </h2>
          {quotation.payments.map((payment, index) => (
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
      {dialog === "pay" && (
        <QuotationPaymentDialog
          key={`pay-${dialogKey}`}
          workspaceId={workspaceId}
          quotation={quotation}
          open
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
