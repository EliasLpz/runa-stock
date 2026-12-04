import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  DEFAULT_TAX_PCT,
  parsePdfLocationContact,
  parsePdfSettings,
  pdfContactLine,
  PDF_SETTINGS_DOC_ID,
  withLocationContact,
} from "@/entities/pdf-settings/model/schema";
import { quotationSchema } from "@/entities/quotation/model/schema";
import { saleSchema } from "@/entities/sale/model/schema";
import { isShareToken } from "@/entities/shared-doc/model/schema";
import { publicQuotation, publicSale } from "@/entities/shared-doc/model/public";
import { loadSharedDoc } from "@/entities/shared-doc/server";
import { parseTheme } from "@/entities/workspace/model/theme";
import { BrandFrame } from "@/entities/workspace/ui/BrandFrame";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { SharedDocView, type SharedDoc } from "@/widgets/shared-doc";

export const metadata: Metadata = { title: "Documento", robots: { index: false } };

async function Document({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  await connection();
  if (!isShareToken(token)) notFound();
  const db = getAdminFirestore();
  if (!db) notFound();
  const owner = (await db.collection("usernames").doc(decodeURIComponent(slug)).get()).data()
    ?.ownerId;
  if (typeof owner !== "string") notFound();
  const loaded = await loadSharedDoc(db, token, owner);
  if (!loaded) notFound();

  let doc: SharedDoc;
  if (loaded.kind === "sale") {
    const parsed = saleSchema.safeParse({ ...loaded.data, id: loaded.docId });
    if (!parsed.success) notFound();
    doc = { kind: "sale", sale: publicSale(parsed.data) };
  } else {
    const parsed = quotationSchema.safeParse({ ...loaded.data, id: loaded.docId });
    if (!parsed.success) notFound();
    doc = { kind: "quotation", quotation: publicQuotation(parsed.data) };
  }

  const pdfSettings = db.collection("workspaces").doc(owner).collection("pdfSettings");
  const [settingsSnapshot, contactSnapshot] = await Promise.all([
    pdfSettings.doc(PDF_SETTINGS_DOC_ID).get(),
    loaded.locationId !== PDF_SETTINGS_DOC_ID ? pdfSettings.doc(loaded.locationId).get() : null,
  ]);
  const contact = parsePdfLocationContact(contactSnapshot?.data());
  const settings =
    settingsSnapshot.exists || contact
      ? withLocationContact(parsePdfSettings(settingsSnapshot.data()), contact)
      : null;
  const theme = parseTheme(loaded.workspace.theme);
  const storeTitle = typeof loaded.workspace.name === "string" ? loaded.workspace.name : "Tienda";
  return (
    <BrandFrame theme={theme}>
      <SharedDocView
        doc={doc}
        storeTitle={storeTitle}
        // La marca del PDF sin logo: ése se lee con sesión (igual que el PDF del pedido).
        brand={{
          businessName: settings?.businessName || storeTitle,
          contactLine: settings ? pdfContactLine(settings) : null,
          watermark: settings?.watermarkEnabled
            ? settings.watermarkText || settings.businessName || null
            : null,
          footer: settings?.footer ?? null,
          logo: null,
          accentHex: theme.primary,
          taxPct: settings?.taxPct ?? DEFAULT_TAX_PCT,
        }}
      />
    </BrandFrame>
  );
}

/**
 * Nota o cotización compartida por enlace (Fase 20, D-20.1): el token aleatorio es la llave, se
 * revoca desde el detalle y la página no se indexa.
 */
export default function SharedDocPage(props: PageProps<"/[slug]/doc/[token]">) {
  return (
    <Suspense fallback={<FullScreenLoader poweredBy />}>
      <Document params={props.params} />
    </Suspense>
  );
}
