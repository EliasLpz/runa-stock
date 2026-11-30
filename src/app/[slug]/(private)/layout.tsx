import { Suspense } from "react";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { PrivateShell } from "./private-shell";

/**
 * Panel privado de una bodega: `/{slug}/…`. Con `cacheComponents`, `params` se espera dentro de
 * `<Suspense>` para que Next prerenderice el cascarón (guía "Await params inside Suspense").
 */
export default function PrivateLayout({ children, params }: LayoutProps<"/[slug]">) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <SlugShell params={params}>{children}</SlugShell>
    </Suspense>
  );
}

async function SlugShell({
  params,
  children,
}: {
  params: LayoutProps<"/[slug]">["params"];
  children: React.ReactNode;
}) {
  const { slug } = await params;
  return <PrivateShell slug={decodeURIComponent(slug)}>{children}</PrivateShell>;
}
