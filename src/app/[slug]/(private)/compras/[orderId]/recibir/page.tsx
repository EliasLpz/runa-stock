import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { ReceivingScreen } from "./receiving-screen";

export const metadata: Metadata = { title: "Recibir" };

async function ReceiveParams({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return <ReceivingScreen orderId={orderId} />;
}

export default function RecibirPage(props: PageProps<"/[slug]/compras/[orderId]/recibir">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <ReceiveParams params={props.params} />
    </Suspense>
  );
}
