import { Image, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { PdfBrand } from "../lib/pdf-brand";

/**
 * Encabezado y pie comunes de los PDF (Ajustes 2). Sólo los importan los módulos de PDF, que se
 * cargan con `import()` al descargar: react-pdf no entra al paquete principal.
 */
const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
    paddingBottom: 10,
    borderBottomWidth: 2,
  },
  identity: { flexDirection: "row", alignItems: "center", gap: 10, maxWidth: 340 },
  logo: { width: 48, height: 48, objectFit: "contain" },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold" },
  business: { fontFamily: "Helvetica-Bold", fontSize: 11 },
  muted: { color: "#555555" },
  mono: { fontFamily: "Courier" },
  right: { alignItems: "flex-end" },
  watermark: {
    position: "absolute",
    top: 330,
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 64,
    fontFamily: "Helvetica-Bold",
    color: "#e4e4e7",
    opacity: 0.6,
    transform: "rotate(-30deg)",
  },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 36,
    right: 36,
    borderTopWidth: 0.5,
    borderColor: "#cccccc",
    paddingTop: 6,
    color: "#555555",
    fontSize: 8,
  },
});

export function PdfHeader({
  brand,
  title,
  subtitle,
  folio,
  date,
}: {
  brand: PdfBrand;
  title: string;
  subtitle: string;
  folio: string;
  date: string;
}) {
  const accent = brand.accentHex ?? "#111111";
  return (
    <View style={[styles.header, { borderColor: accent }]}>
      <View style={styles.identity}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- Image de react-pdf, no un <img> del DOM. */}
        {brand.logo ? <Image src={brand.logo} style={styles.logo} /> : null}
        <View>
          {brand.businessName ? <Text style={styles.business}>{brand.businessName}</Text> : null}
          <Text style={styles.muted}>{subtitle}</Text>
          {brand.contactLine ? <Text style={styles.muted}>{brand.contactLine}</Text> : null}
        </View>
      </View>
      <View style={styles.right}>
        <Text style={[styles.title, { color: accent }]}>{title}</Text>
        <Text style={[styles.mono, { fontSize: 12 }]}>{folio}</Text>
        <Text style={styles.muted}>{date}</Text>
      </View>
    </View>
  );
}

/** Marca de agua: va como primer hijo de cada `<Page>` para quedar debajo del contenido. */
export function PdfWatermark({ brand }: { brand: PdfBrand }) {
  if (!brand.watermark) return null;
  return (
    <Text style={styles.watermark} fixed>
      {brand.watermark}
    </Text>
  );
}

export function PdfFooter({ brand }: { brand: PdfBrand }) {
  if (!brand.footer) return null;
  return (
    <Text style={styles.footer} fixed>
      {brand.footer}
    </Text>
  );
}

/** Espacio que el pie ocupa al fondo de cada página, para que el contenido no le pase encima. */
export const FOOTER_SPACE = 56;
