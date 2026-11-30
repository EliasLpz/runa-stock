"use client";

import { Eye, FileText, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  QUOTATION_STATUS_LABELS,
  QUOTATION_STATUSES,
  QUOTATIONS_PAGE_SIZE,
  quotationExpired,
  quotationReceivableCents,
  useQuotations,
  type Quotation,
  type QuotationStatus,
} from "@/entities/quotation";
import { SellModeHint } from "@/entities/sale";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { useSaleAccess } from "@/entities/team";
import { useWorkspace } from "@/entities/workspace";
import { QuotationDocActions } from "@/features/quotations";
import { useNow } from "@/shared/hooks/useNow";
import { formatCents } from "@/shared/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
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
import { Paginated } from "@/shared/ui/pagination-bar";

const ALL = "__all__";

function day(ms: number) {
  return new Date(ms).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
}

/** Estado y cobro de una cotización (D-8.4: "por cobrar" sólo en las aprobadas). */
export function QuotationStatusBadge({ quotation, now }: { quotation: Quotation; now: number }) {
  if (quotationExpired(quotation, now)) return <Badge variant="outline">Vencida</Badge>;
  return (
    <Badge variant={quotation.status === "approved" ? "secondary" : "outline"}>
      {QUOTATION_STATUS_LABELS[quotation.status]}
    </Badge>
  );
}

function paymentLabel(quotation: Quotation) {
  if (quotation.status === "approved") {
    const due = quotationReceivableCents(quotation);
    return due > 0 ? `Debe ${formatCents(due)}` : "Pagada";
  }
  return quotation.paidCents > 0 ? `Anticipo ${formatCents(quotation.paidCents)}` : "—";
}

/** Cotizaciones de la ubicación activa, con su cobro y el total por cobrar. */
export function QuotationsPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const access = useSaleAccess();
  const now = useNow();
  const { workspace } = useWorkspace(workspaceId);
  const business = workspace?.name ?? "Runa Stock";
  const [status, setStatus] = useState<QuotationStatus | typeof ALL>(ALL);
  const { quotations, isLoading, error } = useQuotations(
    access.canSell ? workspaceId : null,
    access.locationId,
  );

  if (!access.canSell) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Las cotizaciones las ven admin y ventas de cada ubicación.
      </p>
    );
  }

  const rows = quotations.filter((quotation) => status === ALL || quotation.status === status);
  const receivable = quotations.reduce(
    (sum, quotation) => sum + quotationReceivableCents(quotation),
    0,
  );
  const open = quotations.filter((quotation) => quotation.status === "sent");

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Cotizaciones</h1>
          <p className="text-sm text-muted-foreground">{access.locationName}</p>
        </div>
        <Button asChild>
          <Link href={`/${slug}/cotizaciones/nueva`}>
            <Plus />
            Nueva cotización
          </Link>
        </Button>
      </div>
      <SellModeHint mode="quotation" />

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Emitidas", value: String(open.length) },
          {
            label: "En juego",
            value: formatCents(open.reduce((sum, quotation) => sum + quotation.totalCents, 0)),
          },
          { label: "Por cobrar", value: formatCents(receivable) },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card p-3">
            <p className="text-xs text-muted-foreground">{stat.label}</p>
            <p className="font-mono text-lg text-foreground">{stat.value}</p>
          </div>
        ))}
      </div>

      <Select value={status} onValueChange={(next) => setStatus(next as QuotationStatus)}>
        <SelectTrigger className="w-full sm:w-48" aria-label="Estado">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Estado: todos</SelectItem>
          {QUOTATION_STATUSES.map((option) => (
            <SelectItem key={option} value={option}>
              {QUOTATION_STATUS_LABELS[option]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {error && <p className="text-sm text-destructive">No se pudieron cargar las cotizaciones.</p>}
      {isLoading && <Skeleton className="h-40 w-full" />}
      {!isLoading && rows.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <FileText className="size-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            No hay cotizaciones. Arma una para pedidos grandes y mándala por WhatsApp.
          </p>
        </div>
      )}
      {rows.length > 0 && (
        <Paginated items={rows} resetKey={status}>
          {(page) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Folio</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Cobro</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.map((quotation) => (
                  <TableRow key={quotation.id}>
                    <TableCell>
                      <Link
                        href={`/${slug}/cotizaciones/${quotation.id}`}
                        className="font-mono font-medium text-foreground hover:underline"
                      >
                        {quotation.folio}
                      </Link>
                    </TableCell>
                    <TableCell label="Fecha" className="font-mono text-muted-foreground">
                      {day(quotation.issuedAt ?? quotation.createdAt)}
                    </TableCell>
                    <TableCell label="Cliente" className="text-muted-foreground">
                      {quotation.customerName ?? "—"}
                    </TableCell>
                    <TableCell label="Estado">
                      <QuotationStatusBadge quotation={quotation} now={now} />
                    </TableCell>
                    <TableCell label="Cobro" className="font-mono text-muted-foreground">
                      {paymentLabel(quotation)}
                    </TableCell>
                    <TableCell label="Total" className="text-right font-mono">
                      {formatCents(quotation.totalCents)}
                    </TableCell>
                    <TableActionsCell>
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/${slug}/cotizaciones/${quotation.id}`}>
                          <Eye />
                          Ver
                        </Link>
                      </Button>
                      <QuotationDocActions quotation={quotation} business={business} compact />
                    </TableActionsCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Paginated>
      )}
      {quotations.length >= QUOTATIONS_PAGE_SIZE && (
        <p className="text-center text-xs text-muted-foreground">
          Se muestran las {QUOTATIONS_PAGE_SIZE} más recientes.
        </p>
      )}
    </div>
  );
}
