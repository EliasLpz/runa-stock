import { Document, Page, pdf, StyleSheet, Text, View } from "@react-pdf/renderer";
import { includedTaxCents, loadPdfBrand, type PdfBrand } from "@/entities/pdf-settings";
import {
  FOOTER_SPACE,
  PdfFooter,
  PdfHeader,
  PdfWatermark,
} from "@/entities/pdf-settings/ui/pdf-blocks";
import { CONDITION_LABELS, type Condition } from "@/entities/inventory/model/schema";
import {
  discountLabel,
  QUOTABLE_CONDITIONS,
  QUOTATION_STATUS_LABELS,
  type Quotation,
  type QuotationLine,
} from "@/entities/quotation/model/schema";
import { PAYMENT_METHOD_LABELS } from "@/entities/sale/model/schema";
import { formatCents } from "@/shared/lib/format";

/**
 * Cotización en PDF (D-8.5): líneas agrupadas por condición, cada grupo con lo que el cliente debe
 * saber de esa condición; los conceptos libres al final. Sin CFDI. Se genera en el navegador; el
 * módulo se carga con `import()` sólo al descargar.
 */
const GROUP_NOTES: Record<Exclude<Condition, "in_repair">, string> = {
  new: "Nuevo, sin uso.",
  good: "En buen estado, listo para usarse.",
  detail: "Funciona bien; tiene detalles estéticos.",
  repairable: "Requiere reparación: se entrega como está.",
  scrap: "Se vende como está, sin garantía.",
  parts: "Para refacciones: sin garantía de funcionamiento.",
};

const styles = StyleSheet.create({
  page: {
    padding: 36,
    paddingBottom: 36 + FOOTER_SPACE,
    fontSize: 10,
    fontFamily: "Helvetica",
    color: "#111111",
  },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16 },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold" },
  muted: { color: "#555555" },
  mono: { fontFamily: "Courier" },
  group: { marginTop: 12 },
  groupTitle: { fontFamily: "Helvetica-Bold", fontSize: 11 },
  table: { borderTopWidth: 1, borderColor: "#999999", marginTop: 4 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: "#cccccc", paddingVertical: 4 },
  head: { fontFamily: "Helvetica-Bold" },
  product: { flex: 5, paddingRight: 4 },
  qty: { flex: 1, textAlign: "right" },
  price: { flex: 2, textAlign: "right" },
  subtotal: { flex: 2, textAlign: "right" },
  totals: { alignItems: "flex-end", marginTop: 12, gap: 2 },
  total: { fontSize: 12, fontFamily: "Helvetica-Bold" },
  terms: { marginTop: 16, gap: 2 },
});

function day(ms: number) {
  return new Date(ms).toLocaleDateString("es-MX", { dateStyle: "long" });
}

function LinesTable({ lines }: { lines: QuotationLine[] }) {
  return (
    <View style={styles.table}>
      <View style={[styles.row, styles.head]}>
        <Text style={styles.product}>Concepto</Text>
        <Text style={styles.qty}>Piezas</Text>
        <Text style={styles.price}>Precio</Text>
        <Text style={styles.subtotal}>Importe</Text>
      </View>
      {lines.map((line) => (
        <View key={line.lineId} style={styles.row} wrap={false}>
          <Text style={styles.product}>{line.description}</Text>
          <Text style={[styles.qty, styles.mono]}>{line.qty}</Text>
          <Text style={[styles.price, styles.mono]}>{formatCents(line.unitPriceCents)}</Text>
          <Text style={[styles.subtotal, styles.mono]}>
            {formatCents(line.qty * line.unitPriceCents)}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Grupos por condición, en el orden de las condiciones; los libres al final. */
export function quotationGroups(lines: QuotationLine[]) {
  const groups: Array<{ key: string; title: string; note: string | null; lines: QuotationLine[] }> =
    [];
  for (const condition of QUOTABLE_CONDITIONS) {
    const inGroup = lines.filter((line) => line.kind === "product" && line.condition === condition);
    if (inGroup.length > 0) {
      groups.push({
        key: condition,
        title: CONDITION_LABELS[condition],
        note: GROUP_NOTES[condition],
        lines: inGroup,
      });
    }
  }
  const free = lines.filter((line) => line.kind === "free");
  if (free.length > 0)
    groups.push({ key: "free", title: "Otros conceptos", note: null, lines: free });
  return groups;
}

function QuotationDocument({ quotation, brand }: { quotation: Quotation; brand: PdfBrand }) {
  const draft = quotation.status === "draft";
  // IVA incluido, sólo desglosado (Ajustes 8): la tasa congelada, o la vigente en las de antes.
  const taxPct = quotation.taxPct ?? brand.taxPct;
  const tax = includedTaxCents(quotation.totalCents, taxPct);
  return (
    <Document title={`Cotización ${quotation.folio}`}>
      <Page size="LETTER" style={styles.page}>
        <PdfWatermark brand={brand} />
        <PdfHeader
          brand={brand}
          title="Cotización"
          subtitle={quotation.locationName}
          folio={quotation.folio}
          date={day(quotation.issuedAt ?? quotation.createdAt)}
        />
        <Text>Cliente: {quotation.customerName ?? "—"}</Text>
        {/* En el enlace público (Fase 20, D-20.3) no va quién atendió. */}
        {quotation.createdBy ? (
          <Text style={styles.muted}>
            Atendió: {quotation.issuedByName ?? quotation.createdByName ?? "—"}
          </Text>
        ) : null}
        {draft || quotation.status === "rejected" ? (
          <Text style={styles.head}>
            {draft ? "BORRADOR (sin validez)" : QUOTATION_STATUS_LABELS.rejected.toUpperCase()}
          </Text>
        ) : null}

        {quotationGroups(quotation.lines).map((group) => (
          <View key={group.key} style={styles.group}>
            <Text style={styles.groupTitle}>{group.title}</Text>
            {group.note ? <Text style={styles.muted}>{group.note}</Text> : null}
            <LinesTable lines={group.lines} />
          </View>
        ))}

        <View style={styles.totals}>
          <Text>Subtotal {formatCents(quotation.subtotalCents)}</Text>
          {quotation.discountCents > 0 ? (
            <Text>
              {discountLabel(quotation)} −{formatCents(quotation.discountCents)}
            </Text>
          ) : null}
          <Text style={styles.total}>Total {formatCents(quotation.totalCents)}</Text>
          {tax > 0 ? (
            <Text style={styles.muted}>
              Incluye IVA ({Number(taxPct.toFixed(2))}%) {formatCents(tax)}
            </Text>
          ) : null}
          {quotation.payments.map((payment, index) => (
            <Text key={index} style={styles.muted}>
              Anticipo {formatCents(payment.amountCents)} · {PAYMENT_METHOD_LABELS[payment.method]}
              {payment.reference ? ` · Ref. ${payment.reference}` : ""}
            </Text>
          ))}
        </View>

        <View style={styles.terms}>
          {quotation.validUntil ? (
            <Text>Vigente hasta el {day(quotation.validUntil)}.</Text>
          ) : (
            <Text>Vigencia: {quotation.validDays} días a partir de su emisión.</Text>
          )}
          <Text style={styles.muted}>
            Precios en pesos mexicanos. Sujeto a disponibilidad al aprobar.
          </Text>
          {quotation.terms ? <Text>{quotation.terms}</Text> : null}
        </View>
        <PdfFooter brand={brand} />
      </Page>
    </Document>
  );
}

/** El PDF como `Blob` (vista previa de Documentos PDF). */
export async function quotationPdfBlob(quotation: Quotation, workspaceId: string): Promise<Blob> {
  const brand = await loadPdfBrand(workspaceId, quotation.locationId);
  return quotationPdfBlobWithBrand(quotation, brand);
}

/** Con la marca ya armada: la página pública (Fase 20) la recibe del servidor, sin sesión. */
export function quotationPdfBlobWithBrand(quotation: Quotation, brand: PdfBrand): Promise<Blob> {
  return pdf(<QuotationDocument quotation={quotation} brand={brand} />).toBlob();
}

/** Cotización de ejemplo para ver cómo sale el documento sin tocar datos reales. */
export function sampleQuotation(input: {
  terms: string;
  validDays: number;
  locationName: string;
}): Quotation {
  const now = Date.now();
  const lines: QuotationLine[] = [
    {
      lineId: "ejemplo-1",
      kind: "product",
      productId: "ejemplo-1",
      condition: "good",
      description: "Producto de ejemplo",
      qty: 2,
      serialized: false,
      unitPriceCents: 125000,
    },
    {
      lineId: "ejemplo-2",
      kind: "product",
      productId: "ejemplo-2",
      condition: "detail",
      description: "Otro producto (con detalle)",
      qty: 1,
      serialized: false,
      unitPriceCents: 89000,
    },
    {
      lineId: "ejemplo-3",
      kind: "free",
      productId: null,
      condition: null,
      description: "Envío",
      qty: 1,
      serialized: false,
      unitPriceCents: 15000,
    },
  ];
  const subtotalCents = lines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0);
  return {
    id: "ejemplo",
    folio: "C-0000",
    locationId: "main",
    locationName: input.locationName,
    status: "sent",
    customerId: "ejemplo",
    customerName: "Cliente de ejemplo",
    customerPhone: null,
    lines,
    subtotalCents,
    discountCents: 0,
    discountPct: 0,
    discountReason: null,
    totalCents: subtotalCents,
    taxPct: null,
    validDays: input.validDays,
    validUntil: now + input.validDays * 24 * 60 * 60 * 1000,
    terms: input.terms || null,
    notes: null,
    paidCents: 0,
    payments: [],
    paymentAlert: null,
    onlineCheckout: null,
    pointCharge: null,
    refundLog: [],
    saleId: null,
    saleFolio: null,
    ticketId: null,
    createdBy: "ejemplo",
    createdByName: "Tu nombre",
    createdAt: now,
    issuedAt: now,
    issuedByName: "Tu nombre",
    approvedAt: null,
    approvedByName: null,
    rejectedAt: null,
    rejectedByName: null,
    rejectReason: null,
    shareToken: null,
    shareLog: [],
  };
}
