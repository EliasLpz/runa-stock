import Link from "next/link";
import { getPublicFeatureFlags } from "@/entities/feature-flags/server";
import { publicGuideModules } from "@/shared/config/guide-content";
import { BrandMark } from "@/shared/ui/brand-mark";
import { Button } from "@/shared/ui/button";
import { GuideSidebar } from "./_components/GuideSidebar";

/** Guía con el selector de pasos a un lado (estructura de Runa Forge). */
export default async function GuiaLayout({ children }: LayoutProps<"/guia">) {
  // Las páginas con bandera (cobro en línea) sólo se listan con la bandera global encendida.
  const modules = publicGuideModules(await getPublicFeatureFlags()).map(({ slug, title }) => ({
    slug,
    title,
  }));
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <BrandMark className="size-5" />
            <span className="font-mono text-sm font-semibold tracking-tight text-foreground">
              RUNA STOCK
            </span>
            <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[10px] text-primary-text">
              GUÍA
            </span>
          </Link>
          <Button asChild size="sm">
            <Link href="/login">Entrar</Link>
          </Button>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 sm:px-6 md:grid-cols-[240px_minmax(0,1fr)] md:gap-10 md:py-10">
        <aside className="min-w-0 md:sticky md:top-20 md:max-h-[calc(100svh-6rem)] md:self-start md:overflow-y-auto">
          <GuideSidebar modules={modules} />
        </aside>
        <main className="min-w-0 pb-16">{children}</main>
      </div>
    </div>
  );
}
