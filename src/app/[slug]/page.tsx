import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { StorefrontView } from "@/widgets/storefront";
import { loadPublicStore } from "./_store/load-store";

// Sin título propio: el de la bodega (`[slug]/layout.tsx`), que es lo que sale al compartir.

async function MainStore({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await loadPublicStore(decodeURIComponent(slug), null);
  if (!data) notFound();
  return <StorefrontView store={data.store} listings={data.listings} />;
}

/** Tienda pública de la bodega principal: `/{slug}` (§7). */
export default function TiendaPage(props: PageProps<"/[slug]">) {
  return (
    <Suspense fallback={<FullScreenLoader poweredBy />}>
      <MainStore params={props.params} />
    </Suspense>
  );
}
