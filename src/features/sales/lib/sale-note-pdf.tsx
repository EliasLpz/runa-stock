import { Document, Page, pdf, StyleSheet, Text, View } from "@react-pdf/renderer";
import { includedTaxCents, loadPdfBrand, type PdfBrand } from "@/entities/pdf-settings";
import {
  FOOTER_SPACE,
  PdfFooter,
  PdfHeader,
  PdfWatermark,
} from "@/entities/pdf-settings/ui/pdf-blocks";
import { CONDITION_LABELS } from "@/entities/inventory";
import { PAYMENT_METHOD_LABELS, saleBalanceCents, type Sale } from "@/entities/sale";
import { formatCents } from "@/shared/lib/format";

/**
 * Nota de venta (Fase 7): folio, cliente, líneas, total, lo pagado y lo que falta. Se genera en el
 * navegador; el módulo se carga con `import()` sólo al descargar.
 */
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
  table: { borderTopWidth: 1, borderColor: "#999999", marginTop: 8 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: "#cccccc", paddingVertical: 4 },
  head: { fontFamily: "Helvetica-Bold" },
  product: { flex: 5, paddingRight: 4 },
  qty: { flex: 1, textAlign: "right" },
  price: { flex: 2, textAlign: "right" },
  subtotal: { flex: 2, textAlign: "right" },
  totals: { alignItems: "flex-end", marginTop: 8, gap: 2 },
  total: { fontSize: 12, fontFamily: "Helvetica-Bold" },
});

function date(ms: number) {
  return new Date(ms).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" });
}

function SaleNoteDocument({ sale, brand }: { sale: Sale; brand: PdfBrand }) {
  const balance = saleBalanceCents(sale);
  return (
    <Document title={`Nota ${sale.folio}`}>
      <Page size="LETTER" style={styles.page}>
        <PdfWatermark brand={brand} />
        <PdfHeader
          brand={brand}
          title="Nota de venta"
          subtitle={sale.locationName}
          folio={sale.folio}
          date={date(sale.createdAt)}
        />
        <Text>Cliente: {sale.customerName ?? "Mostrador"}</Text>
        {/* En el enlace público (Fase 20, D-20.3) no va quién atendió. */}
        {sale.soldBy ? <Text style={styles.muted}>Atendió: {sale.soldByName ?? "—"}</Text> : null}
        {sale.status === "cancelled" ? <Text style={styles.head}>CANCELADA</Text> : null}

        <View style={styles.table}>
          <View style={[styles.row, styles.head]}>
            <Text style={styles.product}>Producto</Text>
            <Text style={styles.qty}>Piezas</Text>
            <Text style={styles.price}>Precio</Text>
            <Text style={styles.subtotal}>Importe</Text>
          </View>
          {sale.lines.map((line) => (
            <View key={line.lineId} style={styles.row} wrap={false}>
              <View style={styles.product}>
                <Text>{line.productName}</Text>
                <Text style={styles.muted}>
                  {CONDITION_LABELS[line.condition]}
                  {line.serials.length > 0 ? ` · ${line.serials.join(", ")}` : ""}
                </Text>
              </View>
              <Text style={[styles.qty, styles.mono]}>{line.qty}</Text>
              <Text style={[styles.price, styles.mono]}>{formatCents(line.unitPriceCents)}</Text>
              <Text style={[styles.subtotal, styles.mono]}>
                {formatCents(line.qty * line.unitPriceCents)}
              </Text>
            </View>
          ))}
          {sale.extraLines.map((line) => (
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
        <View style={styles.totals}>
          {sale.discountCents > 0 ? (
            <Text style={styles.muted}>
              Descuento{sale.discountReason ? ` (${sale.discountReason})` : ""} −
              {formatCents(sale.discountCents)}
            </Text>
          ) : null}
          <Text style={styles.total}>Total {formatCents(sale.totalCents)}</Text>
          {includedTaxCents(sale.totalCents, brand.taxPct) > 0 ? (
            <Text style={styles.muted}>
              Incluye IVA ({Number(brand.taxPct.toFixed(2))}%){" "}
              {formatCents(includedTaxCents(sale.totalCents, brand.taxPct))}
            </Text>
          ) : null}
          {sale.payments.map((payment, index) => (
            <Text key={index} style={styles.muted}>
              Pagó {formatCents(payment.amountCents)} · {PAYMENT_METHOD_LABELS[payment.method]}
              {payment.reference ? ` · Ref. ${payment.reference}` : ""}
            </Text>
          ))}
          {balance > 0 ? <Text>Por pagar {formatCents(balance)}</Text> : null}
        </View>
        {sale.notes ? <Text style={[styles.muted, { marginTop: 16 }]}>{sale.notes}</Text> : null}
        <PdfFooter brand={brand} />
      </Page>
    </Document>
  );
}

/** La nota como `Blob` (vista previa, Ajustes 8). */
export async function saleNoteBlob(sale: Sale, workspaceId: string): Promise<Blob> {
  const brand = await loadPdfBrand(workspaceId, sale.locationId);
  return saleNoteBlobWithBrand(sale, brand);
}

/** Con la marca ya armada: la página pública (Fase 20) la recibe del servidor, sin sesión. */
export function saleNoteBlobWithBrand(sale: Sale, brand: PdfBrand): Promise<Blob> {
  return pdf(<SaleNoteDocument sale={sale} brand={brand} />).toBlob();
}
