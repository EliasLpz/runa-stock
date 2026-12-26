"use client";

import { Info } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";

/**
 * Explicación de un campo detrás de un ícono "i" (Fase 28, D-28.7): el formulario enseña la
 * etiqueta y lo indispensable; el porqué, a un toque. Se abre con toque o clic, no con hover, para
 * que sirva en el teléfono.
 */
export function HelpHint({
  children,
  label = "Más información",
  className,
}: {
  children: React.ReactNode;
  /** Para lectores de pantalla: de qué es la ayuda. */
  label?: string;
  className?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn(
            "inline-grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:text-primary-text focus-visible:ring-2 focus-visible:ring-ring/50",
            className,
          )}
        >
          <Info className="size-3.5" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 text-sm leading-relaxed text-muted-foreground" align="start">
        {children}
      </PopoverContent>
    </Popover>
  );
}
