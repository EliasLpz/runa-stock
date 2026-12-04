"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useFloatingLift } from "@/shared/lib/floating-lift";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";

const SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;
/** Espacio entre la barra y el botón flotante que sube encima de ella. */
const GAP = 12;

/**
 * Barra de lo marcado (4-dic-2026): aparece abajo, flotando, en cuanto se marca algo, como en la
 * galería del teléfono, y se queda a la mano del pulgar mientras se baja por la lista. Va hasta
 * abajo, a la altura del botón de venta rápida, y ese botón sube encima de ella (`useFloatingLift`);
 * respeta la barra inferior y el área segura de iOS.
 *
 * `summary` dice cuánto va marcado; `note`, por qué algo no aplica; `children` son las acciones
 * (la principal primero).
 */
export function SelectionBar({
  count,
  summary,
  note,
  onClear,
  children,
  className,
}: {
  count: number;
  summary: React.ReactNode;
  note?: React.ReactNode;
  onClear: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  // En el teléfono la X va junto al resumen; en pantallas anchas, al final del renglón.
  const clear = (className: string) => (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      aria-label="Quitar lo marcado"
      className={className}
      onClick={onClear}
    >
      <X />
    </Button>
  );
  const ref = useRef<HTMLDivElement>(null);
  const setLift = useFloatingLift((state) => state.setLift);
  const open = count > 0;
  // El botón flotante sube lo que mide la barra (cambia si el aviso ocupa otro renglón).
  useLayoutEffect(() => {
    const node = ref.current;
    if (!open || !node) return;
    const measure = () => setLift(node.offsetHeight + GAP);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, setLift]);
  useEffect(() => {
    if (!open) setLift(0);
    return () => setLift(0);
  }, [open, setLift]);
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          key="selection-bar"
          ref={ref}
          role="region"
          aria-label="Acciones con lo marcado"
          initial={{ opacity: 0, y: 32, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 32, scale: 0.97 }}
          transition={SPRING}
          className={cn(
            "sticky bottom-[calc(env(safe-area-inset-bottom,0px)+4.75rem)] z-30 flex flex-col gap-2 rounded-2xl border border-primary/40 bg-card/95 p-3 shadow-xl shadow-black/20 backdrop-blur sm:flex-row sm:items-center md:bottom-6",
            className,
          )}
        >
          <div className="flex items-start justify-between gap-2 sm:flex-1 sm:items-center">
            <div className="flex min-w-0 flex-col" aria-live="polite">
              <span className="text-sm font-medium text-foreground">{summary}</span>
              {note && <span className="text-xs text-muted-foreground">{note}</span>}
            </div>
            {clear("sm:hidden")}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end [&>*:first-child:nth-last-child(odd)]:col-span-2">
            {children}
          </div>
          {clear("max-sm:hidden")}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
