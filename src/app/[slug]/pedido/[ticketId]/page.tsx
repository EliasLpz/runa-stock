import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { storefrontId, storefrontSchema } from "@/entities/storefront/model/schema";
import { loadTrackedTicket } from "@/entities/storefront/server";
import { ticketSchema } from "@/entities/ticket/model/schema";
import { parseTheme } from "@/entities/workspace/model/theme";
import { BrandFrame } from "@/entities/workspace/ui/BrandFrame";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { TicketTracking } from "@/widgets/storefront";

export const metadata: Metadata = { title: "Tu pedido", robots: { index: false } };

async function Tracking({ params }: { params: Promise<{ slug: string; ticketId: string }> }) {
  const { slug, ticketId } = await params;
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
  const theme = parseTheme((await db.collection("workspaces").doc(owner).get()).data()?.theme);
  return (
    <BrandFrame theme={theme}>
      <TicketTracking
        ticketId={ticketId}
        status={ticket.data.status}
        storeTitle={storefront.success ? storefront.data.title : "Tienda"}
        whatsapp={storefront.success ? storefront.data.whatsapp : null}
        lines={ticket.data.lines}
        totalCents={ticket.data.totalCents}
      />
    </BrandFrame>
  );
}

/** Seguimiento público de un ticket (el id largo hace de llave; no se indexa). */
export default function PedidoPage(props: PageProps<"/[slug]/pedido/[ticketId]">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <Tracking params={props.params} />
    </Suspense>
  );
}
