import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { QuotationScreen } from "./quotation-screen";

export const metadata: Metadata = { title: "Cotización" };

async function QuotationParams({ params }: { params: Promise<{ quotationId: string }> }) {
  const { quotationId } = await params;
  return <QuotationScreen quotationId={quotationId} />;
}

export default function CotizacionPage(props: PageProps<"/[slug]/cotizaciones/[quotationId]">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <QuotationParams params={props.params} />
    </Suspense>
  );
}
