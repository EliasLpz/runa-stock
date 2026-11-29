"use client";

import { useEffect } from "react";
import { logger } from "@/shared/lib/logger";

/**
 * Registra `public/sw.js` (patrón de Runa Forge). Sólo en producción: en `next dev` un worker
 * guardando estáticos estorba al recargar en caliente. Sin worker Chrome no ofrece instalar la app.
 */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => {
        logger.actionError("PwaRegister.register", error);
      });
    };

    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register);
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
