"use client";

import { useSyncExternalStore } from "react";

function subscribe(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getSnapshot(): boolean {
  return !navigator.onLine;
}

function getServerSnapshot(): boolean {
  return false;
}

/**
 * Refleja el estado real de conexión del navegador (Fase 35) escuchando los eventos
 * nativos `online`/`offline`. `useSyncExternalStore` evita el parpadeo de hidratación
 * (SSR siempre asume "en línea", ya que no hay `navigator` en el servidor) y comparte un
 * único listener entre todos los componentes que lo consumen.
 */
export function useNetworkStatus(): { isOffline: boolean } {
  const isOffline = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { isOffline };
}
