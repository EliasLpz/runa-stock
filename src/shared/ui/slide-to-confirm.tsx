"use client";

import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { ChevronsRight, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/shared/lib/utils";

const SPRING = { type: "spring", stiffness: 420, damping: 34 } as const;
/** Qué tanto del recorrido hay que deslizar para confirmar. */
const THRESHOLD = 0.85;
const HANDLE = 48;
const PADDING = 4;

/**
 * Deslizar para confirmar (como en la venta rápida de Runa Forge): una acción que no se deshace
 * fácil (cobrar) no sale de un toque por las prisas o en una pantalla chica. Se arrastra la perilla
 * hasta el final; si se suelta antes, regresa con resorte. Con teclado, Enter o espacio sobre la
 * perilla confirman (es un gesto deliberado).
 */
export function SlideToConfirm({
  label,
  onConfirm,
  disabled = false,
  busy = false,
  className,
}: {
  /** Lo que dice el riel, p. ej. "Desliza para cobrar $350.00". */
  label: React.ReactNode;
  onConfirm: () => void;
  disabled?: boolean;
  busy?: boolean;
  className?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const [max, setMax] = useState(0);
  const fill = useTransform(x, (value) => value + HANDLE + PADDING);
  const labelOpacity = useTransform(x, [0, Math.max(1, max * 0.6)], [1, 0]);
  const locked = disabled || busy;

  function measure() {
    const width = trackRef.current?.offsetWidth ?? 0;
    const next = Math.max(0, width - HANDLE - PADDING * 2);
    if (next !== max) setMax(next);
    return next;
  }

  // El recorrido depende del ancho (cajón del teléfono o diálogo): se mide al montar y al cambiar.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      setMax(Math.max(0, track.offsetWidth - HANDLE - PADDING * 2));
    });
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  function reset() {
    animate(x, 0, SPRING);
  }

  function confirm() {
    if (locked) return;
    const end = measure();
    animate(x, end, SPRING);
    onConfirm();
    // Regresa sola: si el cobro falla, se puede volver a intentar; si sale, el diálogo se cierra.
    window.setTimeout(reset, 600);
  }

  return (
    <div
      ref={trackRef}
      // Dentro del cajón del teléfono (vaul), arrastrar de lado no debe mover el cajón.
      data-vaul-no-drag
      onPointerEnter={measure}
      className={cn(
        "relative h-14 w-full touch-pan-y overflow-hidden rounded-full border border-border bg-muted select-none",
        locked && "opacity-60",
        className,
      )}
    >
      <motion.div
        aria-hidden
        className="absolute inset-y-0 left-0 rounded-full bg-primary/20"
        style={{ width: fill }}
      />
      <motion.span
        className="pointer-events-none absolute inset-0 flex items-center justify-center pl-12 font-mono text-sm font-medium text-foreground"
        style={{ opacity: labelOpacity }}
      >
        {label}
      </motion.span>
      <motion.button
        type="button"
        role="slider"
        aria-label={typeof label === "string" ? label : "Desliza para confirmar"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-disabled={locked}
        disabled={locked}
        drag={locked ? false : "x"}
        dragConstraints={{ left: 0, right: max }}
        dragElastic={0}
        dragMomentum={false}
        onPointerDown={measure}
        onDragEnd={() => {
          const end = measure();
          if (end > 0 && x.get() >= end * THRESHOLD) confirm();
          else reset();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            confirm();
          }
        }}
        style={{ x, width: HANDLE, height: HANDLE, top: PADDING, left: PADDING }}
        whileTap={locked ? undefined : { scale: 0.96 }}
        className="absolute flex cursor-grab items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing disabled:cursor-not-allowed"
      >
        {busy ? <Loader2 className="size-5 animate-spin" /> : <ChevronsRight className="size-5" />}
      </motion.button>
    </div>
  );
}
