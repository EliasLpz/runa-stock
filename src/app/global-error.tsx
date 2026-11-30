"use client";

import { useEffect } from "react";
import { logger } from "@/shared/lib/logger";
import "./globals.css";

/**
 * Error en el layout raíz (fase 2, F2-2): reemplaza todo el documento, así que trae su propio
 * `<html>`, sus estilos y nada de providers (ni tema ni sesión). Lo mínimo para avisar, reportar y
 * reintentar.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest: unknown }).digest)
      : undefined;

  useEffect(() => {
    logger.captureException("Error en el layout raíz", error, { digest });
  }, [error, digest]);

  return (
    <html lang="es">
      <body className="flex min-h-svh items-center justify-center bg-background px-4 text-foreground antialiased">
        <title>Algo salió mal · Runa Stock</title>
        <main className="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-border bg-card p-8 text-center">
          <h1 className="text-xl font-semibold tracking-tight">Algo salió mal</h1>
          <p className="text-sm text-muted-foreground">
            Runa Stock no pudo cargar. Ya quedó registrado. Código:{" "}
            <span className="font-mono text-foreground">{digest ?? "sin código"}</span>
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Reintentar
          </button>
        </main>
      </body>
    </html>
  );
}
