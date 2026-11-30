import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { IncomingTransferScreen } from "./incoming-transfer-screen";

export const metadata: Metadata = { title: "Asignación" };

async function TransferParams({
  params,
}: {
  params: Promise<{ slug: string; transferId: string }>;
}) {
  const { slug, transferId } = await params;
  return <IncomingTransferScreen transferId={transferId} backHref={`/${slug}/existencias`} />;
}

export default function AsignacionRecibidaPage(
  props: PageProps<"/[slug]/existencias/asignaciones/[transferId]">,
) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <TransferParams params={props.params} />
    </Suspense>
  );
}
