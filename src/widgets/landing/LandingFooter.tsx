import Link from "next/link";
import { APP_VERSION } from "@/shared/lib/app-version";
import { BrandMark } from "@/shared/ui/brand-mark";

export function LandingFooter() {
  return (
    <footer className="border-t border-border px-4 pt-10 pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 text-center sm:flex-row sm:items-start sm:justify-between sm:text-left">
        <div className="flex flex-col items-center gap-2 sm:items-start">
          <div className="flex items-center gap-2">
            <BrandMark className="size-4.5" />
            <span className="font-mono text-sm font-semibold text-foreground">RUNA STOCK</span>
            <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
              v{APP_VERSION}
            </span>
          </div>
          <p className="max-w-xs text-xs text-muted-foreground">
            Inventario para bodegas y sus puntos de venta: compras, asignaciones, ventas, cuenta
            corriente y tienda en línea.
          </p>
        </div>

        <div className="flex gap-10">
          <div className="flex flex-col gap-2 text-sm">
            <span className="text-xs font-medium text-muted-foreground uppercase">Recursos</span>
            <Link href="/guia" className="text-muted-foreground hover:text-foreground">
              Guía de uso
            </Link>
            <Link href="/#capturas" className="text-muted-foreground hover:text-foreground">
              Capturas
            </Link>
          </div>
          <div className="flex flex-col gap-2 text-sm">
            <span className="text-xs font-medium text-muted-foreground uppercase">Legal</span>
            <Link href="/legal/terminos" className="text-muted-foreground hover:text-foreground">
              Términos de uso
            </Link>
            <Link href="/legal/privacidad" className="text-muted-foreground hover:text-foreground">
              Privacidad
            </Link>
          </div>
          <div className="flex flex-col gap-2 text-sm">
            <span className="text-xs font-medium text-muted-foreground uppercase">Cuenta</span>
            <Link href="/login" className="text-muted-foreground hover:text-foreground">
              Entrar
            </Link>
          </div>
        </div>
      </div>

      <p className="mt-8 text-center text-xs text-muted-foreground">
        © Runa Stock. Todos los derechos reservados.
      </p>
    </footer>
  );
}
