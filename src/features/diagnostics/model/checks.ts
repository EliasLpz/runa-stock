"use client";

import { Bell, Bug, Database, Mail, type LucideIcon } from "lucide-react";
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
  /** Variantes a elegir antes de correrla (p. ej. qué plantilla de correo); la primera, por omisión. */
  options?: Array<{ value: string; label: string }>;
  run: (option?: string) => Promise<CheckResult>;
};

const IS_DEV = process.env.NODE_ENV !== "production";

type DiagnosticsResponse = { marker: string; ms?: number; id?: string; devices?: number };

function callServer(check: "log" | "email" | "firestore" | "push-existencia", template?: string) {
  return authedFetch<DiagnosticsResponse>("/api/admin/diagnostics", {
    method: "POST",
    body: JSON.stringify({ check, ...(template ? { template } : {}) }),
  });
}

/** Plantillas de correo que se pueden mandar de prueba (mismos valores que la ruta). */
const EMAIL_TEMPLATES = [
  { value: "basico", label: "Correo básico" },
  { value: "invitacion", label: "Invitación al equipo" },
  { value: "bodega-aprobada", label: "Bodega aprobada" },
  { value: "ticket-recibido", label: "Pedido de la tienda: recibido" },
  { value: "ticket-listo", label: "Pedido de la tienda: listo" },
  { value: "ticket-cancelado", label: "Pedido de la tienda: cancelado" },
  { value: "existencia-baja", label: "Se está acabando (correo de la mañana)" },
  { value: "campana", label: "Campaña a clientes (desde el subdominio)" },
];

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
          ? `Enviados (${marker}). En local sólo salen en la terminal y en la consola del navegador: a Error Reporting llegan desde App Hosting.`
          : `Enviados. Búscalos en Error Reporting en 1 o 2 minutos: ${marker}`,
      };
    },
  },
  {
    id: "correo",
    title: "Correo",
    description:
      "Manda sólo a tu correo la plantilla que elijas, con la marca de tu bodega (nombre, tienda, enlace y correo de contacto) y un pedido de ejemplo, tal como le llegaría a alguien. Si falta la llave en el servidor, lo dice y no manda nada.",
    actionLabel: "Mandarme esta plantilla",
    icon: Mail,
    options: EMAIL_TEMPLATES,
    run: async (template) => {
      const { marker, id } = await callServer("email", template);
      const label = EMAIL_TEMPLATES.find((item) => item.value === template)?.label ?? "Correo";
      // El id de Resend sirve para buscarlo en su panel (Emails) y ver si se entregó.
      return {
        ok: true,
        summary: `${label}: Resend lo aceptó (${id ?? "sin id"}). Revisa tu bandeja y spam: ${marker}`,
      };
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
  {
    id: "push-existencia",
    title: "Aviso push «Se está acabando»",
    description:
      "Manda el aviso al teléfono de un producto de ejemplo a quien lo recibiría en tu bodega (admin y ventas de la principal), sin vender nada ni esperar al correo de la mañana.",
    actionLabel: "Mandar aviso de prueba",
    icon: Bell,
    run: async () => {
      const { devices, marker } = await callServer("push-existencia");
      return devices
        ? { ok: true, summary: `Se mandó a ${devices} dispositivo(s): ${marker}` }
        : {
            ok: false,
            summary:
              "No salió a ningún dispositivo. Activa los avisos en este teléfono o navegador (la campana de arriba) y revisa que «Al momento (push)» esté prendido en Inicio → Se está acabando.",
          };
    },
  },
];
