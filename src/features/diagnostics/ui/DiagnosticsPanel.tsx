"use client";

import { Bug, Loader2, Mail } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { runEmailCheck, runLogCheck } from "../api/diagnostics";

const IS_DEV = process.env.NODE_ENV !== "production";

type Check = "log" | "email";

/**
 * Pruebas de la plataforma (fase 2): que los errores lleguen a Error Reporting y que Resend mande
 * correos. Sólo en la consola del super admin.
 */
export function DiagnosticsPanel() {
  const [running, setRunning] = useState<Check | null>(null);
  const [lastMarker, setLastMarker] = useState<string | null>(null);

  async function run(check: Check) {
    setRunning(check);
    try {
      const marker = check === "log" ? await runLogCheck() : await runEmailCheck();
      setLastMarker(marker);
      toast.success(check === "log" ? "Errores de prueba enviados" : "Correo de prueba enviado", {
        description:
          check === "log"
            ? IS_DEV
              ? "En desarrollo salen en la terminal y en la consola del navegador."
              : `Búscalos en Error Reporting en 1 o 2 minutos: ${marker}`
            : `Revisa tu bandeja (y spam): ${marker}`,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo hacer la prueba");
    } finally {
      setRunning(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-medium text-foreground">Registro de errores</h2>
          <p className="text-sm text-muted-foreground">
            Manda un error de servidor y uno de navegador marcados como prueba. En producción
            aparecen en Google Cloud → Error Reporting como{" "}
            <span className="font-mono">runa-stock-server</span> y{" "}
            <span className="font-mono">runa-stock-web</span>.
          </p>
        </div>
        <Button
          variant="outline"
          className="self-start"
          disabled={running !== null}
          onClick={() => void run("log")}
        >
          {running === "log" ? <Loader2 className="animate-spin" /> : <Bug />}
          Probar registro de errores
        </Button>
      </section>
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-medium text-foreground">Correo</h2>
          <p className="text-sm text-muted-foreground">
            Manda un correo de prueba a tu propio correo con Resend. Sin la llave en el servidor
            avisa que falta y no manda nada.
          </p>
        </div>
        <Button
          variant="outline"
          className="self-start"
          disabled={running !== null}
          onClick={() => void run("email")}
        >
          {running === "email" ? <Loader2 className="animate-spin" /> : <Mail />}
          Mandarme un correo de prueba
        </Button>
      </section>
      {lastMarker && (
        <p className="text-xs text-muted-foreground">
          Última marca: <span className="font-mono text-foreground">{lastMarker}</span>
        </p>
      )}
    </div>
  );
}
