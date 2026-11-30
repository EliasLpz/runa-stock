"use client";

import { useEffect } from "react";
import { logger } from "@/shared/lib/logger";

/**
 * Lo que nadie atrapó en el navegador (fase 2, F2-2): una excepción en un manejador de eventos o
 * una promesa rechazada sin `catch`. Los errores de render los atrapan `error.tsx` y
 * `global-error.tsx`; esto cubre el resto y lo manda por el logger, que en producción lo reporta.
 *
 * Se filtra el ruido que no es nuestro: scripts de otro origen ("Script error."), extensiones del
 * navegador y el aviso benigno de `ResizeObserver`.
 */
const NOISE = [/^Script error\.?$/i, /ResizeObserver loop/i];
const FOREIGN_SOURCE = /^(chrome|moz|safari(-web)?)-extension:\/\//;

function isNoise(message: string, source?: string, stack?: string): boolean {
  if (NOISE.some((pattern) => pattern.test(message))) return true;
  if (source && FOREIGN_SOURCE.test(source)) return true;
  return Boolean(stack && /(chrome|moz|safari(-web)?)-extension:\/\//.test(stack));
}

export function ErrorListener() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      const error: unknown = event.error ?? event.message;
      const stack = event.error instanceof Error ? event.error.stack : undefined;
      if (isNoise(event.message ?? "", event.filename, stack)) return;
      logger.captureException("window.onerror", error);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason: unknown = event.reason;
      const message = reason instanceof Error ? reason.message : String(reason);
      const stack = reason instanceof Error ? reason.stack : undefined;
      if (isNoise(message, undefined, stack)) return;
      logger.captureException("Promesa rechazada sin catch", reason);
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
