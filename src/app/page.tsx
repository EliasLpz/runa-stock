import Link from "next/link";
import { APP_VERSION } from "@/shared/lib/app-version";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";

/**
 * Placeholder hasta la landing de la Fase 16: marca, versión y entrada a `/login`.
 */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-24 text-center">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="grid size-10 place-items-center rounded-lg bg-primary font-mono text-lg font-semibold text-primary-foreground"
        >
          RS
        </span>
        <h1 className="text-3xl font-semibold tracking-tight">Runa Stock</h1>
      </div>
      <p className="max-w-md text-balance text-muted-foreground">
        Inventario para bodegas y sus puntos de venta: compras, asignaciones, ventas y cuenta
        corriente.
      </p>
      <Button asChild size="lg">
        <Link href="/login">Entrar</Link>
      </Button>
      <Badge variant="outline" className="font-mono">
        v{APP_VERSION}
      </Badge>
    </main>
  );
}
