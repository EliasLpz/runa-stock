import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { PurchaseOrderScreen } from "./purchase-order-screen";

export const metadata: Metadata = { title: "Orden de compra" };

async function OrderParams({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return <PurchaseOrderScreen orderId={orderId} />;
}

export default function OrdenPage(props: PageProps<"/[slug]/compras/[orderId]">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <OrderParams params={props.params} />
    </Suspense>
  );
}
