"use client";

import { useEffect } from "react";
import { listenForInstallPrompt } from "@/features/pwa-install";
import { logger } from "@/shared/lib/logger";

/**
 * Registra `public/sw.js` (patrón de Runa Forge). Sólo en producción: en `next dev` un worker
 * guardando estáticos estorba al recargar en caliente. Sin worker Chrome no ofrece instalar la app.
 * También guarda `beforeinstallprompt` desde la primera carga para el aviso de instalar del panel
 * (`PwaInstallPrompt`): Chrome lo dispara una vez y casi siempre antes de entrar al panel.
 */
export function PwaRegister() {
  useEffect(() => {
    listenForInstallPrompt();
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
