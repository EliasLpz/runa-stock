import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  parseFeatureOverrides,
  parseFeaturePilots,
} from "@/entities/feature-flags/model/feature-flags";
import { getFeatureFlagsOnServer } from "@/entities/feature-flags/server";
import { onlinePayVisibility, paymentVisibility } from "@/entities/payment-details/model/schema";
import { loadLinkedCharge, loadPaymentDetails } from "@/entities/payment-details/server";
import { findPendingOrder, getPaymentProvider } from "@/entities/payment/server";
import { intentDocId } from "@/entities/payment/model/intent";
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
import { OrderProcessing, TicketTracking } from "@/widgets/storefront";
import type { TrackingPayReturn } from "@/widgets/storefront/TicketTracking";

export const metadata: Metadata = { title: "Tu pedido", robots: { index: false } };

function millis(value: unknown): number | null {
  // El pedido del servidor (Fase 18) guarda milisegundos; el alta anónima, un Timestamp.
  if (typeof value === "number") return value;
  return value && typeof (value as { toMillis?: unknown }).toMillis === "function"
    ? (value as { toMillis: () => number }).toMillis()
    : null;
}

function first(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

/**
 * Al volver de pagar (Fase 18): el simulado deja `pago=pagado|rechazado` y Mercado Pago
 * `status`/`collection_status`. Sólo es un aviso: lo que vale es lo que asienta el webhook.
 */
function payReturn(query: {
  pago?: string | string[];
  status?: string | string[];
  collection_status?: string | string[];
}): TrackingPayReturn | null {
  const pago = first(query.pago);
  if (pago === "pagado") return "approved";
  if (pago === "rechazado") return "rejected";
  if (pago === "vencido") return "expired";
  const status = first(query.collection_status) ?? first(query.status);
  if (status === "approved") return "approved";
  if (status === "pending" || status === "in_process") return "pending";
  if (status === "rejected") return "rejected";
  return null;
}

async function Tracking({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; ticketId: string }>;
  searchParams: Promise<{
    nuevo?: string | string[];
    pago?: string | string[];
    status?: string | string[];
    collection_status?: string | string[];
  }>;
}) {
  const { slug, ticketId } = await params;
  const query = await searchParams;
  const { nuevo } = query;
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
  if (!raw) {
    // Cobro al pedir (18.5): el ticket nace cuando el proveedor confirma; mientras, "confirmando".
    const pending = await findPendingOrder(db, owner, ticketId);
    if (!pending) notFound();
    const workspace = (await db.collection("workspaces").doc(owner).get()).data();
    const sfId = storefrontId(owner, pending.locationId);
    const sf = (await db.collection("storefronts").doc(sfId).get()).data();
    const title = sf?.title;
    const branchSlug = typeof sf?.branchSlug === "string" ? sf.branchSlug : null;
    const result = payReturn(query);
    return (
      <BrandFrame theme={parseTheme(workspace?.theme)}>
        <OrderProcessing
          storeTitle={typeof title === "string" ? title : "Tienda"}
          ticketId={ticketId}
          result={
            pending.status === "expired" ? "expired" : result === "rejected" ? "rejected" : result
          }
          retryUrl={pending.retryUrl}
          // Relativa a `/{slug}/pedido/{id}`: sirve igual en la plataforma y en un dominio propio.
          storeHref={
            pending.locationId !== "main" && branchSlug
              ? `../p/${encodeURIComponent(branchSlug)}`
              : "../"
          }
        />
      </BrandFrame>
    );
  }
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
  // Con sólo el cobro en línea encendido se ve el "Pagado", pero nunca los datos de pago.
  const detailsFlag = Boolean(flags?.enablePaymentDetails && flags.enableStorefronts);
  const onlineFlag = Boolean(flags?.enableOnlinePayments && flags.enableStorefronts);
  const payment = paymentVisibility({
    flagEnabled: detailsFlag || onlineFlag,
    workspaceActive: workspace?.status === "active",
    ticketCancelled: ticket.data.status === "cancelled",
    details: detailsFlag ? details : null,
    charge,
  });
  // Fase 18: "Pagar $X en línea" con el enlace vigente que generó el punto (el del simulador no
  // se ofrece donde el simulador no existe, p. ej. la siembra en producción).
  const visible = onlinePayVisibility({
    flagEnabled: onlineFlag,
    workspaceActive: workspace?.status === "active",
    ticketCancelled: ticket.data.status === "cancelled",
    charge,
  });
  const online = visible && getPaymentProvider(visible.provider) ? visible : null;
  const contact = parsePdfLocationContact(contactSnapshot?.data());
  const settings =
    settingsSnapshot.exists || contact
      ? withLocationContact(parsePdfSettings(settingsSnapshot.data()), contact)
      : null;
  const storeTitle = storefront.success ? storefront.data.title : "Tienda";
  // Pedido con OXXO esperando su pago (18.5): la ficha sigue en el intento mientras no venza.
  const orderIntent = ticket.data.orderIntentId
    ? (
        await db
          .collection("paymentIntents")
          .doc(intentDocId(owner, ticket.data.orderIntentId))
          .get()
      ).data()
    : undefined;
  const awaiting =
    ticket.data.orderIntentId &&
    !ticket.data.saleId &&
    ticket.data.status !== "cancelled" &&
    ticket.data.payment?.status === "pending"
      ? {
          url:
            orderIntent?.status === "open" && typeof orderIntent.checkoutUrl === "string"
              ? orderIntent.checkoutUrl
              : null,
        }
      : null;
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
        online={online ? { url: online.url, amountCents: online.amountCents } : null}
        payReturn={onlineFlag ? payReturn(query) : null}
        fulfillment={ticket.data.fulfillment}
        shippingTracking={ticket.data.shippingTracking}
        awaitingPayment={awaiting}
        paidOnOrder={Boolean(ticket.data.orderIntentId && ticket.data.saleId)}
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
