import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { SaleScreen } from "./sale-screen";

export const metadata: Metadata = { title: "Venta" };

async function SaleParams({ params }: { params: Promise<{ slug: string; saleId: string }> }) {
  const { slug, saleId } = await params;
  return <SaleScreen saleId={saleId} backHref={`/${slug}/ventas`} />;
}

export default function VentaPage(props: PageProps<"/[slug]/ventas/[saleId]">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <SaleParams params={props.params} />
    </Suspense>
  );
}
