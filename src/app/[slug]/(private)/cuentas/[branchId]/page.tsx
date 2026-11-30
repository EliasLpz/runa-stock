import type { Metadata } from "next";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { StatementScreen } from "./statement-screen";

export const metadata: Metadata = { title: "Estado de cuenta" };

async function StatementParams({
  params,
}: {
  params: Promise<{ slug: string; branchId: string }>;
}) {
  const { slug, branchId } = await params;
  return <StatementScreen branchId={branchId} backHref={`/${slug}/cuentas`} />;
}

export default function EstadoDeCuentaPage(props: PageProps<"/[slug]/cuentas/[branchId]">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <StatementParams params={props.params} />
    </Suspense>
  );
}
