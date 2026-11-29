import Link from "next/link";
import { BrandMark } from "@/shared/ui/brand-mark";

export default function GuiaLayout({ children }: LayoutProps<"/guia">) {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <Link href="/" className="flex items-center gap-2">
            <BrandMark className="size-6" />
            <span className="font-mono text-sm font-semibold tracking-tight text-foreground">
              RUNA STOCK
            </span>
          </Link>
          <nav className="flex items-center gap-1 text-xs font-medium">
            <Link
              href="/guia"
              className="rounded-md px-2.5 py-1.5 text-muted-foreground hover:text-foreground"
            >
              Guía
            </Link>
            <Link
              href="/login"
              className="rounded-md px-2.5 py-1.5 text-muted-foreground hover:text-foreground"
            >
              Entrar
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 py-10 pb-16">
        {children}
      </main>
    </div>
  );
}
