import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { UnitScreen } from "./unit-screen";

export const metadata: Metadata = { title: "Unidad" };

async function UnitParams({ params }: { params: Promise<{ unitId: string }> }) {
  const { unitId } = await params;
  return <UnitScreen unitId={unitId} />;
}

export default function UnidadPage(props: PageProps<"/[slug]/inventario/unidades/[unitId]">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <UnitParams params={props.params} />
    </Suspense>
  );
}
