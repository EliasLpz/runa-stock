import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { ProductScreen } from "./product-screen";

export const metadata: Metadata = { title: "Producto" };

async function ProductParams({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  return <ProductScreen productId={productId} />;
}

export default function ProductoPage(props: PageProps<"/[slug]/catalogo/[productId]">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <ProductParams params={props.params} />
    </Suspense>
  );
}
