import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { NewQuotationScreen } from "./new-quotation-screen";

export const metadata: Metadata = { title: "Nueva cotización" };

async function WithTicket({
  searchParams,
}: {
  searchParams: Promise<{ ticket?: string | string[] }>;
}) {
  const { ticket } = await searchParams;
  return <NewQuotationScreen ticketId={typeof ticket === "string" && ticket ? ticket : null} />;
}

/** `?ticket={id}`: convierte un ticket de la tienda en cotización (D-12.3). */
export default function NuevaCotizacionPage(props: PageProps<"/[slug]/cotizaciones/nueva">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <WithTicket searchParams={props.searchParams} />
    </Suspense>
  );
}
