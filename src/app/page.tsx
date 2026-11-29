import { APP_VERSION } from "@/shared/lib/app-version";
import { Badge } from "@/shared/ui/badge";

/**
 * Placeholder de la Fase 0: sólo marca y versión. La entrada real (login, selector de bodega)
 * llega en la Fase 1 y la landing en la Fase 16.
 */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="bg-primary text-primary-foreground grid size-10 place-items-center rounded-lg font-mono text-lg font-semibold"
        >
          RS
        </span>
        <h1 className="text-3xl font-semibold tracking-tight">Runa Stock</h1>
      </div>
      <p className="text-muted-foreground max-w-md text-balance">
        Inventario para bodegas y sus puntos de venta: compras, asignaciones, ventas y cuenta
        corriente.
      </p>
      <Badge variant="outline" className="font-mono">
        v{APP_VERSION}
      </Badge>
    </main>
  );
}
