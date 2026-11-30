"use client";

import { Bug, Database, Mail, type LucideIcon } from "lucide-react";
import { authedFetch } from "@/shared/api/authed-fetch";
import { flushClientErrors } from "@/shared/lib/client-error-sink";
import { logger } from "@/shared/lib/logger";

/**
 * Pruebas de salud de `/admin` → Pruebas (fase 2). Cada una comprueba una pieza de la plataforma
 * sin pasar por un flujo de negocio. Para sumar una: agrega su entrada aquí y, si necesita al
 * servidor, su `check` en `/api/admin/diagnostics`.
 */

export type CheckResult = { ok: true; summary: string } | { ok: false; summary: string };

export type HealthCheck = {
  id: string;
  title: string;
  description: string;
  actionLabel: string;
  icon: LucideIcon;
  run: () => Promise<CheckResult>;
};

const IS_DEV = process.env.NODE_ENV !== "production";

type DiagnosticsResponse = { marker: string; ms?: number };

function callServer(check: "log" | "email" | "firestore") {
  return authedFetch<DiagnosticsResponse>("/api/admin/diagnostics", {
    method: "POST",
    body: JSON.stringify({ check }),
  });
}

export const HEALTH_CHECKS: HealthCheck[] = [
  {
    id: "errores",
    title: "Registro de errores",
    description:
      "Manda un error de servidor y uno de navegador con la misma marca. En producción aparecen en Google Cloud → Error Reporting como runa-stock-server y runa-stock-web.",
    actionLabel: "Probar registro de errores",
    icon: Bug,
    run: async () => {
      const { marker } = await callServer("log");
      logger.captureException(
        "Prueba de registro de errores (navegador)",
        new Error(`Error de prueba de Runa Stock ${marker}`),
        { prueba: true, marker },
      );
      flushClientErrors();
      return {
        ok: true,
        summary: IS_DEV
          ? `Enviados (${marker}). En desarrollo salen en la terminal y en la consola del navegador.`
          : `Enviados. Búscalos en Error Reporting en 1 o 2 minutos: ${marker}`,
      };
    },
  },
  {
    id: "correo",
    title: "Correo",
    description:
      "Manda un correo de prueba a tu propio correo con Resend. Si falta la llave en el servidor, lo dice y no manda nada.",
    actionLabel: "Mandarme un correo de prueba",
    icon: Mail,
    run: async () => {
      const { marker } = await callServer("email");
      return { ok: true, summary: `Enviado. Revisa tu bandeja (y spam): ${marker}` };
    },
  },
  {
    id: "firestore",
    title: "Firestore desde el servidor",
    description:
      "Lee un documento con el Admin SDK, como lo hacen las rutas que mueven inventario y dinero, y mide cuánto tarda.",
    actionLabel: "Probar Firestore",
    icon: Database,
    run: async () => {
      const { ms } = await callServer("firestore");
      return { ok: true, summary: `Respondió en ${ms ?? "?"} ms.` };
    },
  },
];
