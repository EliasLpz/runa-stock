import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { TransferScreen } from "./transfer-screen";

export const metadata: Metadata = { title: "Asignación" };

async function TransferParams({
  params,
}: {
  params: Promise<{ slug: string; transferId: string }>;
}) {
  const { slug, transferId } = await params;
  return <TransferScreen transferId={transferId} backHref={`/${slug}/asignaciones`} />;
}

export default function AsignacionPage(props: PageProps<"/[slug]/asignaciones/[transferId]">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <TransferParams params={props.params} />
    </Suspense>
  );
}
