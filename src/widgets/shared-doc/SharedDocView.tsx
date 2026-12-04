"use client";

import { Download, FileText } from "lucide-react";
import { CONDITION_LABELS } from "@/entities/inventory/model/schema";
import type { PdfBrand } from "@/entities/pdf-settings";
import { includedTaxCents } from "@/entities/pdf-settings/model/schema";
import { discountLabel, quotationExpired, type Quotation } from "@/entities/quotation/model/schema";
import { PAYMENT_METHOD_LABELS, saleBalanceCents, type Sale } from "@/entities/sale/model/schema";
import { useNow } from "@/shared/hooks/useNow";
import { formatCents } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { PdfPreviewDialog } from "@/shared/ui/pdf-preview-dialog";
import { PoweredBy } from "@/shared/ui/powered-by";

export type SharedDoc = { kind: "sale"; sale: Sale } | { kind: "quotation"; quotation: Quotation };

type Row = {
  key: string;
  name: string;
  detail: string | null;
  qty: number;
  unitPriceCents: number;
};

function day(ms: number) {
  return new Date(ms).toLocaleDateString("es-MX", { dateStyle: "long" });
}

function rows(doc: SharedDoc): Row[] {
  if (doc.kind === "sale") {
    return [
      ...doc.sale.lines.map((line) => ({
        key: line.lineId,
        name: line.productName,
        detail: [CONDITION_LABELS[line.condition], ...line.serials].join(" · "),
        qty: line.qty,
        unitPriceCents: line.unitPriceCents,
      })),
      ...doc.sale.extraLines.map((line) => ({
        key: line.lineId,
        name: line.description,
        detail: null,
        qty: line.qty,
        unitPriceCents: line.unitPriceCents,
      })),
    ];
  }
  return doc.quotation.lines.map((line) => ({
    key: line.lineId,
    name: line.description,
    detail: line.condition ? CONDITION_LABELS[line.condition] : null,
    qty: line.qty,
    unitPriceCents: line.unitPriceCents,
  }));
}

function Status({ doc }: { doc: SharedDoc }) {
  const now = useNow();
  let text: string | null = null;
  if (doc.kind === "sale" && doc.sale.status === "cancelled") text = "Esta venta se canceló.";
  if (doc.kind === "quotation") {
    const { quotation } = doc;
    if (quotation.status === "rejected") text = "Esta cotización se rechazó.";
    else if (quotation.status === "approved") text = "Cotización aprobada.";
    else if (quotationExpired(quotation, now))
      text = `Esta cotización venció el ${day(quotation.validUntil ?? 0)}. Pide una nueva.`;
  }
  if (!text) return null;
  return (
    <p className="rounded-lg border border-border bg-muted p-3 text-sm text-foreground">{text}</p>
  );
}

/**
 * Documento compartido por enlace (Fase 20, D-20.1 y D-20.3): la nota o la cotización como la ve
 * el cliente, con la marca de la bodega, y su PDF. Llega ya recortado del servidor (sin costos,
 * notas internas ni quién cobró).
 */
export function SharedDocView({
  doc,
  brand,
  storeTitle,
}: {
  doc: SharedDoc;
  brand: PdfBrand;
  storeTitle: string;
}) {
  const isSale = doc.kind === "sale";
  const folio = isSale ? doc.sale.folio : doc.quotation.folio;
  const title = isSale ? "Nota de venta" : "Cotización";
  const date = isSale ? doc.sale.createdAt : (doc.quotation.issuedAt ?? doc.quotation.createdAt);
  const customer = isSale ? doc.sale.customerName : doc.quotation.customerName;
  const totalCents = isSale ? doc.sale.totalCents : doc.quotation.totalCents;
  const discountCents = isSale ? doc.sale.discountCents : doc.quotation.discountCents;
  const discount = isSale
    ? `Descuento${doc.sale.discountReason ? ` (${doc.sale.discountReason})` : ""}`
    : discountLabel(doc.quotation);
  const taxPct = isSale ? brand.taxPct : (doc.quotation.taxPct ?? brand.taxPct);
  const tax = includedTaxCents(totalCents, taxPct);
  const payments = isSale ? doc.sale.payments : doc.quotation.payments;
  const balance = isSale ? saleBalanceCents(doc.sale) : 0;
  const fileName = `${isSale ? "nota" : "cotizacion"}-${folio}.pdf`;

  async function build() {
    if (doc.kind === "sale") {
      const { saleNoteBlobWithBrand } = await import("@/features/sales/lib/sale-note-pdf");
      return saleNoteBlobWithBrand(doc.sale, brand);
    }
    const { quotationPdfBlobWithBrand } = await import("@/features/quotations/lib/quotation-pdf");
    return quotationPdfBlobWithBrand(doc.quotation, brand);
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-10">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{brand.businessName || storeTitle}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {title} <span className="font-mono">{folio}</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          {day(date)}
          {customer ? ` · ${customer}` : ""}
        </p>
      </div>
      <Status doc={doc} />
      <ul className="flex flex-col gap-2">
        {rows(doc).map((row) => (
          <li
            key={row.key}
            className="flex justify-between gap-3 rounded-lg border border-border bg-card p-3 text-sm"
          >
            <span className="flex min-w-0 flex-col">
              <span className="text-foreground">
                <span className="font-mono">{row.qty}</span> × {row.name}
              </span>
              {row.detail ? (
                <span className="text-xs text-muted-foreground">{row.detail}</span>
              ) : null}
            </span>
            <span className="shrink-0 font-mono text-muted-foreground">
              {formatCents(row.qty * row.unitPriceCents)}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-col items-end gap-1 text-sm">
        {discountCents > 0 && (
          <p className="text-muted-foreground">
            {discount} <span className="font-mono">−{formatCents(discountCents)}</span>
          </p>
        )}
        <p className="text-muted-foreground">
          Total <span className="font-mono text-lg text-foreground">{formatCents(totalCents)}</span>
        </p>
        {tax > 0 && (
          <p className="text-xs text-muted-foreground">
            Incluye IVA ({Number(taxPct.toFixed(2))}%){" "}
            <span className="font-mono">{formatCents(tax)}</span>
          </p>
        )}
        {payments.map((payment, index) => (
          <p key={index} className="text-xs text-muted-foreground">
            {isSale ? "Pagado" : "Anticipo"}{" "}
            <span className="font-mono">{formatCents(payment.amountCents)}</span> ·{" "}
            {PAYMENT_METHOD_LABELS[payment.method]}
          </p>
        ))}
        {isSale && doc.sale.status !== "cancelled" && (
          <p className="text-foreground">
            {balance > 0 ? (
              <>
                Por pagar <span className="font-mono">{formatCents(balance)}</span>
              </>
            ) : (
              "Pagada"
            )}
          </p>
        )}
      </div>
      {!isSale && (
        <div className="flex flex-col gap-1 rounded-lg border border-border bg-card p-3 text-sm">
          <p className="text-foreground">
            {doc.quotation.validUntil
              ? `Vigente hasta el ${day(doc.quotation.validUntil)}.`
              : `Vigencia: ${doc.quotation.validDays} días a partir de su emisión.`}
          </p>
          <p className="text-muted-foreground">
            Precios en pesos mexicanos. Sujeto a disponibilidad al aprobar.
          </p>
          {doc.quotation.terms ? (
            <p className="whitespace-pre-line text-muted-foreground">{doc.quotation.terms}</p>
          ) : null}
        </div>
      )}
      <PdfPreviewDialog
        title={`${title} ${folio}`}
        fileName={fileName}
        description="Guárdalo o compártelo."
        build={build}
        trigger={
          <Button>
            <Download />
            Descargar PDF
          </Button>
        }
      />
      {brand.contactLine ? (
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <FileText className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {brand.contactLine}
        </p>
      ) : null}
      <PoweredBy className="pt-4" />
    </div>
  );
}
