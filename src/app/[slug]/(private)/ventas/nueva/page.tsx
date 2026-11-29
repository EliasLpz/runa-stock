import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { NewSaleScreen } from "./new-sale-screen";

export const metadata: Metadata = { title: "Venta normal" };

async function WithTicket({
  searchParams,
}: {
  searchParams: Promise<{ ticket?: string | string[] }>;
}) {
  const { ticket } = await searchParams;
  return <NewSaleScreen ticketId={typeof ticket === "string" && ticket ? ticket : null} />;
}

/** `?ticket={id}`: venta al entregar un ticket de la tienda (D-12.3). */
export default function NuevaVentaPage(props: PageProps<"/[slug]/ventas/nueva">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <WithTicket searchParams={props.searchParams} />
    </Suspense>
  );
}
