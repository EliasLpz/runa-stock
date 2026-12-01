import { Loader2 } from "lucide-react";
import { PoweredBy } from "./powered-by";

/**
 * Pantalla de espera mientras se resuelve sesión, cuenta o bodega. `poweredBy` en las páginas
 * públicas de una bodega (tienda, su login, pedidos): es lo primero que ve quien abre su app
 * instalada, y ahí también se lee que el sistema es de Runa Stock (1.2.0).
 */
export function FullScreenLoader({
  label = "Cargando…",
  poweredBy = false,
}: {
  label?: string;
  poweredBy?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="relative flex min-h-svh flex-1 flex-col items-center justify-center gap-3 bg-background p-6 text-muted-foreground"
    >
      <Loader2 className="size-6 animate-spin" aria-hidden />
      <span className="text-sm">{label}</span>
      {poweredBy && (
        <PoweredBy className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))]" />
      )}
    </div>
  );
}
