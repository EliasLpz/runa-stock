"use client";

import { authedFetch } from "@/shared/api/authed-fetch";
import { flushClientErrors } from "@/shared/lib/client-error-sink";
import { logger } from "@/shared/lib/logger";

/**
 * Prueba de registro de errores: uno de servidor (lo registra la ruta) y uno de navegador (por la
 * misma cola que usa el logger en producción). Los dos llevan la misma marca para buscarlos.
 */
export async function runLogCheck(): Promise<string> {
  const { marker } = await authedFetch<{ marker: string }>("/api/admin/diagnostics", {
    method: "POST",
    body: JSON.stringify({ check: "log" }),
  });
  logger.captureException(
    "Prueba de registro de errores (navegador)",
    new Error(`Error de prueba de Runa Stock ${marker}`),
    { prueba: true, marker },
  );
  flushClientErrors();
  return marker;
}

export async function runEmailCheck(): Promise<string> {
  const { marker } = await authedFetch<{ marker: string }>("/api/admin/diagnostics", {
    method: "POST",
    body: JSON.stringify({ check: "email" }),
  });
  return marker;
}
