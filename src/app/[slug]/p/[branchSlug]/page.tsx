import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { StorefrontView } from "@/widgets/storefront";
import { loadPublicStore } from "../../_store/load-store";

export const metadata: Metadata = { title: "Tienda" };

async function BranchStore({ params }: { params: Promise<{ slug: string; branchSlug: string }> }) {
  const { slug, branchSlug } = await params;
  const data = await loadPublicStore(decodeURIComponent(slug), decodeURIComponent(branchSlug));
  if (!data) notFound();
  return <StorefrontView store={data.store} listings={data.listings} />;
}

/** Tienda pública de un punto: `/{slug}/p/{branchSlug}` (§7). */
export default function TiendaPuntoPage(props: PageProps<"/[slug]/p/[branchSlug]">) {
  return (
    <Suspense fallback={<FullScreenLoader poweredBy />}>
      <BranchStore params={props.params} />
    </Suspense>
  );
}
