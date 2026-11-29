import { cn } from "@/shared/lib/utils";

/** Marca de Runa Stock. Usa `primary`: en la Fase 13 toma el color de cada bodega. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg bg-primary font-mono text-xs font-semibold text-primary-foreground",
        className,
      )}
    >
      RS
    </span>
  );
}
