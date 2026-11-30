import { Document, Link, Page, pdf, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { PdfBrand } from "@/entities/pdf-settings";
import {
  FOOTER_SPACE,
  PdfFooter,
  PdfHeader,
  PdfWatermark,
} from "@/entities/pdf-settings/ui/pdf-blocks";
import { ticketLineName, type TicketLine } from "@/entities/ticket/model/schema";
import { formatCents } from "@/shared/lib/format";

/**
 * Comprobante de un pedido de la tienda (Ajustes 9): lo que el cliente pidió, el total al precio de
 * vitrina y, sobre todo, la dirección para seguirlo. Quien cierra la pantalla del pedido ya no tenía
 * cómo volver a ella; con el PDF guardado o mandado por WhatsApp, el enlace se queda con él.
 *
 * No es una cotización ni una nota: el aviso dice que el importe es el de antes de cualquier cambio
 * y que la tienda se comunica para confirmar. Se arma en el navegador del cliente, sin sesión, así
 * que no lleva logo (ése se lee con sesión); el resto de la marca viene del servidor.
 */
export type OrderPdfInput = {
  code: string;
  storeTitle: string;
  customerName: string | null;
  createdAt: number | null;
  lines: TicketLine[];
  totalCents: number;
  trackingUrl: string;
  whatsapp: string | null;
  brand: PdfBrand;
};

const styles = StyleSheet.create({
  page: {
    padding: 36,
    paddingBottom: 36 + FOOTER_SPACE,
    fontSize: 10,
    fontFamily: "Helvetica",
    color: "#111111",
  },
  muted: { color: "#555555" },
  mono: { fontFamily: "Courier" },
  table: { borderTopWidth: 1, borderColor: "#999999", marginTop: 12 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: "#cccccc", paddingVertical: 4 },
  head: { fontFamily: "Helvetica-Bold" },
  product: { flex: 5, paddingRight: 4 },
  qty: { flex: 1, textAlign: "right" },
  price: { flex: 2, textAlign: "right" },
  subtotal: { flex: 2, textAlign: "right" },
  totals: { alignItems: "flex-end", marginTop: 8, gap: 2 },
  total: { fontSize: 12, fontFamily: "Helvetica-Bold" },
  notice: {
    marginTop: 18,
    padding: 10,
    borderWidth: 1,
    borderColor: "#999999",
    borderRadius: 4,
    gap: 4,
  },
  noticeTitle: { fontFamily: "Helvetica-Bold" },
  tracking: { marginTop: 14, gap: 3 },
  link: { color: "#1d4ed8", textDecoration: "underline" },
});

function date(ms: number | null) {
  return ms ? new Date(ms).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" }) : "";
}

function OrderDocument({ order }: { order: OrderPdfInput }) {
  const unpriced = order.lines.some((line) => line.priceCents === null);
  return (
    <Document title={`Pedido ${order.code}`}>
      <Page size="LETTER" style={styles.page}>
        <PdfWatermark brand={order.brand} />
        <PdfHeader
          brand={order.brand}
          title="Pedido"
          subtitle={order.storeTitle}
          folio={order.code}
          date={date(order.createdAt)}
        />
        {order.customerName ? <Text>Cliente: {order.customerName}</Text> : null}

        <View style={styles.table}>
          <View style={[styles.row, styles.head]}>
            <Text style={styles.product}>Producto</Text>
            <Text style={styles.qty}>Piezas</Text>
            <Text style={styles.price}>Precio</Text>
            <Text style={styles.subtotal}>Importe</Text>
          </View>
          {order.lines.map((line) => (
            <View
              key={`${line.productId}-${line.condition ?? "good"}`}
              style={styles.row}
              wrap={false}
            >
              <Text style={styles.product}>{ticketLineName(line)}</Text>
              <Text style={[styles.qty, styles.mono]}>{line.qty}</Text>
              <Text style={[styles.price, styles.mono]}>
                {line.priceCents !== null ? formatCents(line.priceCents) : "Por confirmar"}
              </Text>
              <Text style={[styles.subtotal, styles.mono]}>
                {line.priceCents !== null ? formatCents(line.qty * line.priceCents) : "—"}
              </Text>
            </View>
          ))}
        </View>
        <View style={styles.totals}>
          <Text style={styles.total}>Total estimado {formatCents(order.totalCents)}</Text>
          {unpriced ? (
            <Text style={styles.muted}>No incluye lo que dice “Por confirmar”.</Text>
          ) : null}
        </View>

        <View style={styles.notice} wrap={false}>
          <Text style={styles.noticeTitle}>Este importe todavía no es el precio final</Text>
          <Text>
            Es el total con los precios de la tienda al momento de pedir, antes de cualquier cambio
            de precio, de existencias o de envío. {order.storeTitle} se pondrá en contacto contigo
            para confirmar el precio final y la entrega.
          </Text>
          {order.whatsapp ? (
            <Text style={styles.muted}>WhatsApp de la tienda: {order.whatsapp}</Text>
          ) : null}
        </View>

        <View style={styles.tracking} wrap={false}>
          <Text style={styles.head}>Sigue tu pedido aquí</Text>
          <Link src={order.trackingUrl} style={[styles.link, styles.mono]}>
            {order.trackingUrl}
          </Link>
          <Text style={styles.muted}>
            Guarda este archivo o el enlace: ahí ves en qué va tu pedido aunque cierres la página.
          </Text>
        </View>
        <PdfFooter brand={order.brand} />
      </Page>
    </Document>
  );
}

export async function orderPdfBlob(order: OrderPdfInput): Promise<Blob> {
  return pdf(<OrderDocument order={order} />).toBlob();
}
