import { Globe } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

/**
 * Aviso del extra de dominio propio (1.2.5) en lo que sólo aplica con dominio: la app instalable,
 * la ruta de la tienda, la dirección del enlace. El dominio lo da de alta el super admin, así que
 * se pide a soporte. Colores por token.
 */
export function CustomDomainNote({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground",
        className,
      )}
    >
      <Globe className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
      <span>
        {children} <span className="text-muted-foreground">Pídelo a soporte de Runa Stock.</span>
      </span>
    </p>
  );
}
