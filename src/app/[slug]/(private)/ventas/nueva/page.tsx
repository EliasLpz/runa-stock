import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { NewSaleScreen } from "./new-sale-screen";

export const metadata: Metadata = { title: "Venta normal" };

async function WithTicket({
  searchParams,
}: {
  searchParams: Promise<{ ticket?: string | string[]; entregar?: string | string[] }>;
}) {
  const { ticket, entregar } = await searchParams;
  const ticketId = typeof ticket === "string" && ticket ? ticket : null;
  return (
    <NewSaleScreen ticketId={ticketId} deliverTicket={ticketId !== null && entregar === "1"} />
  );
}

/**
 * `?ticket={id}`: venta de un ticket de la tienda (D-12.3); con `&entregar=1`, además lo entrega
 * (entregar un ticket exige su venta).
 */
export default function NuevaVentaPage(props: PageProps<"/[slug]/ventas/nueva">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <WithTicket searchParams={props.searchParams} />
    </Suspense>
  );
}
