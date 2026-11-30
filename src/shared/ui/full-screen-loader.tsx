import { Loader2 } from "lucide-react";

/** Pantalla de espera mientras se resuelve sesión, cuenta o bodega. */
export function FullScreenLoader({ label = "Cargando…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-svh flex-1 flex-col items-center justify-center gap-3 bg-background p-6 text-muted-foreground"
    >
      <Loader2 className="size-6 animate-spin" aria-hidden />
      <span className="text-sm">{label}</span>
    </div>
  );
}
