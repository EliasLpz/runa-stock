import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  parseFeatureOverrides,
  parseFeaturePilots,
} from "@/entities/feature-flags/model/feature-flags";
import { getFeatureFlagsOnServer } from "@/entities/feature-flags/server";
import { paymentVisibility } from "@/entities/payment-details/model/schema";
import { loadLinkedCharge, loadPaymentDetails } from "@/entities/payment-details/server";
import {
  DEFAULT_TAX_PCT,
  parsePdfSettings,
  parsePdfLocationContact,
  pdfContactLine,
  withLocationContact,
  PDF_SETTINGS_DOC_ID,
} from "@/entities/pdf-settings/model/schema";
import { storefrontId, storefrontSchema } from "@/entities/storefront/model/schema";
import { loadTrackedTicket } from "@/entities/storefront/server";
import { ticketSchema } from "@/entities/ticket/model/schema";
import { parseTheme } from "@/entities/workspace/model/theme";
import { BrandFrame } from "@/entities/workspace/ui/BrandFrame";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { TicketTracking } from "@/widgets/storefront";

export const metadata: Metadata = { title: "Tu pedido", robots: { index: false } };

function millis(value: unknown): number | null {
  return value && typeof (value as { toMillis?: unknown }).toMillis === "function"
    ? (value as { toMillis: () => number }).toMillis()
    : null;
}

async function Tracking({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; ticketId: string }>;
  searchParams: Promise<{ nuevo?: string | string[] }>;
}) {
  const { slug, ticketId } = await params;
  const { nuevo } = await searchParams;
  await connection();
  const db = getAdminFirestore();
  if (!db) notFound();
  const owner = (await db.collection("usernames").doc(decodeURIComponent(slug)).get()).data()
    ?.ownerId;
  if (typeof owner !== "string") notFound();
  const raw = await loadTrackedTicket(db, owner, ticketId);
  const ticket = raw
    ? ticketSchema.safeParse({
        ...raw,
        id: ticketId,
        createdAt: 0,
        updatedAt: null,
      })
    : null;
  if (!ticket?.success) notFound();
  const sfId = storefrontId(owner, ticket.data.locationId);
  const storefront = storefrontSchema.safeParse({
    ...(await db.collection("storefronts").doc(sfId).get()).data(),
    id: sfId,
  });
  const pdfSettings = db.collection("workspaces").doc(owner).collection("pdfSettings");
  const locationId = ticket.data.locationId;
  const [workspaceSnapshot, settingsSnapshot, contactSnapshot] = await Promise.all([
    db.collection("workspaces").doc(owner).get(),
    pdfSettings.doc(PDF_SETTINGS_DOC_ID).get(),
    // Contacto del punto que atiende el pedido (1.1.6); lo vacío se toma de la bodega.
    locationId !== PDF_SETTINGS_DOC_ID ? pdfSettings.doc(locationId).get() : null,
  ]);
  const workspace = workspaceSnapshot.data();
  const theme = parseTheme(workspace?.theme);
  // Fase 17 (D-17.4): "Cómo pagar" sólo con la bandera, la bodega activa, el ticket vivo, una
  // venta o cotización ligada con saldo y los datos de pago encendidos.
  const [flags, details, charge] = await Promise.all([
    getFeatureFlagsOnServer({
      featureOverrides: parseFeatureOverrides(workspace?.featureOverrides),
      featurePilots: parseFeaturePilots(workspace?.featurePilots),
    }),
    loadPaymentDetails(db, owner, locationId),
    loadLinkedCharge(db, owner, ticket.data),
  ]);
  const payment = paymentVisibility({
    flagEnabled: Boolean(flags?.enablePaymentDetails && flags.enableStorefronts),
    workspaceActive: workspace?.status === "active",
    ticketCancelled: ticket.data.status === "cancelled",
    details,
    charge,
  });
  const contact = parsePdfLocationContact(contactSnapshot?.data());
  const settings =
    settingsSnapshot.exists || contact
      ? withLocationContact(parsePdfSettings(settingsSnapshot.data()), contact)
      : null;
  const storeTitle = storefront.success ? storefront.data.title : "Tienda";
  return (
    <BrandFrame theme={theme}>
      <TicketTracking
        ticketId={ticketId}
        status={ticket.data.status}
        storeTitle={storeTitle}
        whatsapp={storefront.success ? storefront.data.whatsapp : null}
        lines={ticket.data.lines}
        totalCents={ticket.data.totalCents}
        customerName={ticket.data.customerName}
        createdAt={millis(raw?.createdAt)}
        justPlaced={nuevo === "1"}
        payment={
          payment.show === "details"
            ? {
                show: "details",
                balanceCents: payment.balanceCents,
                // Sólo lo que el cliente necesita (sin quién editó ni cuándo).
                details: {
                  holder: payment.details.holder,
                  bank: payment.details.bank,
                  clabe: payment.details.clabe,
                  cardNumber: payment.details.cardNumber,
                  payLinkUrl: payment.details.payLinkUrl,
                  instructions: payment.details.instructions,
                },
              }
            : payment.show === "paid"
              ? { show: "paid", totalCents: payment.totalCents }
              : null
        }
        // La marca del PDF del pedido, sin logo: ése se lee con sesión (ver `order-pdf`).
        brand={{
          businessName: settings?.businessName || storeTitle,
          contactLine: settings ? pdfContactLine(settings) : null,
          watermark: null,
          footer: settings?.footer ?? null,
          logo: null,
          accentHex: theme.primary,
          taxPct: settings?.taxPct ?? DEFAULT_TAX_PCT,
        }}
      />
    </BrandFrame>
  );
}

/** Seguimiento público de un ticket (el id largo hace de llave; no se indexa). */
export default function PedidoPage(props: PageProps<"/[slug]/pedido/[ticketId]">) {
  return (
    <Suspense fallback={<FullScreenLoader poweredBy />}>
      <Tracking params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
