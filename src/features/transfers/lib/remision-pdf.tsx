import { Document, Page, pdf, StyleSheet, Text, View } from "@react-pdf/renderer";
import { loadPdfBrand, type PdfBrand } from "@/entities/pdf-settings";
import {
  FOOTER_SPACE,
  PdfFooter,
  PdfHeader,
  PdfWatermark,
} from "@/entities/pdf-settings/ui/pdf-blocks";
import { PAYMENT_MODE_LABELS } from "@/entities/branch";
import { CONDITION_LABELS } from "@/entities/inventory";
import type { Transfer } from "@/entities/transfer";
import { formatCents } from "@/shared/lib/format";

/**
 * Remisión de una asignación (Fase 6): folio, punto, líneas con su precio a punto congelado,
 * forma de pago y firmas de quien entrega y quien recibe. Se genera en el navegador; este módulo
 * se carga con `import()` sólo al descargar (react-pdf pesa).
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
  product: { flex: 4, paddingRight: 4 },
  condition: { flex: 2 },
  qty: { flex: 1, textAlign: "right" },
  price: { flex: 2, textAlign: "right" },
  subtotal: { flex: 2, textAlign: "right" },
  total: { flexDirection: "row", justifyContent: "flex-end", marginTop: 8, fontSize: 12 },
  signatures: { flexDirection: "row", justifyContent: "space-between", marginTop: 64 },
  signature: {
    width: "40%",
    borderTopWidth: 1,
    borderColor: "#111111",
    paddingTop: 4,
    textAlign: "center",
  },
});

function date(ms: number | null) {
  return ms ? new Date(ms).toLocaleDateString("es-MX", { dateStyle: "long" }) : "—";
}

function RemisionDocument({
  transfer,
  from,
  brand,
}: {
  transfer: Transfer;
  from: string;
  brand: PdfBrand;
}) {
  return (
    <Document title={`Remisión ${transfer.folio}`}>
      <Page size="LETTER" style={styles.page}>
        <PdfWatermark brand={brand} />
        <PdfHeader
          brand={brand}
          title="Remisión"
          subtitle={from}
          folio={transfer.folio}
          date={date(transfer.sentAt ?? transfer.createdAt)}
        />
        <Text>
          Para: <Text style={styles.head}>{transfer.toLocationName}</Text>
        </Text>
        <Text>Forma de pago: {PAYMENT_MODE_LABELS[transfer.paymentMode]}</Text>
        {transfer.notes ? <Text style={styles.muted}>Nota: {transfer.notes}</Text> : null}

        <View style={styles.table}>
          <View style={[styles.row, styles.head]}>
            <Text style={styles.product}>Producto</Text>
            <Text style={styles.condition}>Condición</Text>
            <Text style={styles.qty}>Piezas</Text>
            <Text style={styles.price}>Precio</Text>
            <Text style={styles.subtotal}>Importe</Text>
          </View>
          {transfer.lines.map((line) => (
            <View key={line.lineId} style={styles.row} wrap={false}>
              <View style={styles.product}>
                <Text>{line.productName}</Text>
                {line.serials.length > 0 ? (
                  <Text style={[styles.mono, styles.muted]}>{line.serials.join(", ")}</Text>
                ) : null}
              </View>
              <Text style={styles.condition}>{CONDITION_LABELS[line.condition]}</Text>
              <Text style={[styles.qty, styles.mono]}>{line.qty}</Text>
              <Text style={[styles.price, styles.mono]}>{formatCents(line.branchPriceCents)}</Text>
              <Text style={[styles.subtotal, styles.mono]}>
                {formatCents(line.qty * line.branchPriceCents)}
              </Text>
            </View>
          ))}
        </View>
        <View style={styles.total}>
          <Text>
            Total:{" "}
            <Text style={[styles.mono, styles.head]}>{formatCents(transfer.totalCents)}</Text>
          </Text>
        </View>

        <View style={styles.signatures}>
          <Text style={styles.signature}>Entrega</Text>
          <Text style={styles.signature}>Recibe</Text>
        </View>
        <PdfFooter brand={brand} />
      </Page>
    </Document>
  );
}

/** Genera la remisión y la descarga como `AS-0001.pdf`. */
export async function downloadRemision(
  transfer: Transfer,
  from: string,
  workspaceId: string,
): Promise<void> {
  const brand = await loadPdfBrand(workspaceId);
  const blob = await pdf(
    <RemisionDocument transfer={transfer} from={from} brand={brand} />,
  ).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${transfer.folio}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
