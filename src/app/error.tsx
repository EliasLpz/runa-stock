"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { logger } from "@/shared/lib/logger";
import { Button } from "@/shared/ui/button";
import { StatusScreen } from "@/shared/ui/status-screen";

/**
 * Error de render en cualquier pantalla debajo del layout raíz (fase 2, F2-2). Antes no había y se
 * veía la página genérica de Next sin dejar rastro. Ahora se reporta a Error Reporting (logger en
 * producción) con el `digest`, que es el mismo identificador que deja el servidor en sus registros.
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest: unknown }).digest)
      : undefined;

  useEffect(() => {
    logger.captureException("Pantalla de error", error, { digest });
  }, [error, digest]);

  return (
    <StatusScreen
      icon={TriangleAlert}
      tone="destructive"
      title="Algo salió mal"
      description={
        <>
          No pudimos mostrar esta pantalla. Ya quedó registrado. Intenta de nuevo y, si sigue
          pasando, avísanos con este código:{" "}
          <span className="font-mono text-foreground">{digest ?? "sin código"}</span>
        </>
      }
    >
      <Button onClick={() => retry()}>Reintentar</Button>
      <Button variant="ghost" asChild>
        <Link href="/">Ir al inicio</Link>
      </Button>
    </StatusScreen>
  );
}
