"use client";

import { Expand, ImageOff } from "lucide-react";
import { useState } from "react";
import { cn } from "@/shared/lib/utils";
import { Dialog, DialogContent, DialogTitle } from "@/shared/ui/dialog";

type AppScreenshotProps = {
  src: string;
  alt: string;
  className?: string;
};

/**
 * Captura real de la app (patrón de Runa Forge), generada por `npm run capture:guide` contra la
 * bodega demo sembrada. La usan la landing y `/guia`. Si el archivo aún no existe cae en un aviso de
 * "captura pendiente" en vez de un ícono de imagen rota.
 *
 * Clic (o el botón de ampliar, siempre visible en touch) la abre a tamaño completo en un `Dialog`:
 * las miniaturas de la cuadrícula quedan chicas para leer texto real de la interfaz.
 */
export function AppScreenshot({ src, alt, className }: AppScreenshotProps) {
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  if (failed) {
    return (
      <div
        className={cn(
          "flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/50 p-4 text-center",
          className,
        )}
      >
        <ImageOff className="size-6 text-muted-foreground" aria-hidden />
        <p className="max-w-xs text-xs text-muted-foreground">
          Captura pendiente. Corre{" "}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-primary-text">
            npm run capture:guide
          </code>{" "}
          para generarla.
        </p>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setExpanded(true)}
        aria-label={`Ampliar captura: ${alt}`}
        className="group relative block w-full cursor-zoom-in rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- capturas estáticas locales del script de Playwright, no requieren optimización de next/image. */}
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={cn(
            "w-full rounded-xl border border-border shadow-2xl shadow-black/30",
            className,
          )}
        />
        <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/0 opacity-0 transition-all group-hover:bg-black/40 group-hover:opacity-100 pointer-coarse:opacity-100 pointer-coarse:group-hover:bg-black/0">
          <span className="flex size-9 items-center justify-center rounded-full bg-background/80 ring-1 ring-border">
            <Expand className="size-4 text-foreground" aria-hidden />
          </span>
        </span>
      </button>

      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent className="max-w-[calc(100%-2rem)] border-none bg-transparent p-0 shadow-none ring-0 sm:max-w-6xl">
          <DialogTitle className="sr-only">{alt}</DialogTitle>
          {/* eslint-disable-next-line @next/next/no-img-element -- misma captura estática, sólo a tamaño completo. */}
          <img
            src={src}
            alt={alt}
            className="max-h-[88svh] w-full rounded-xl border border-border object-contain shadow-2xl"
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
