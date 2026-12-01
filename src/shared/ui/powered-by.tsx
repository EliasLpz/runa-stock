import { cn } from "@/shared/lib/utils";
import { BrandMark } from "./brand-mark";

/** Landing de la plataforma: a donde lleva "Powered by Runa Stock" desde cualquier dominio. */
export const PLATFORM_LANDING_URL = "https://stock.runaforge.app";

/**
 * "Powered by Runa Stock" (1.2.0) en lo que ve el público de una bodega (su tienda, su login, la
 * pantalla de carga y el seguimiento de pedidos), también en su dominio propio. No se configura:
 * la marca es de la bodega, el sistema es de Runa Stock. Colores por token: dentro de `BrandFrame`
 * toma los de la bodega.
 */
export function PoweredBy({ className }: { className?: string }) {
  return (
    <a
      href={PLATFORM_LANDING_URL}
      target="_blank"
      rel="noopener"
      className={cn(
        "inline-flex items-center gap-1.5 self-center text-xs text-muted-foreground transition-colors hover:text-foreground",
        className,
      )}
    >
      <BrandMark className="size-3.5 text-current" />
      <span>
        Powered by <span className="font-semibold">Runa Stock</span>
      </span>
    </a>
  );
}
