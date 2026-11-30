"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * El origen de la página (`https://tienda.com`), o `null` mientras se pinta en el servidor. Sale
 * del navegador y no de una variable de entorno porque una bodega puede tener su dominio propio.
 */
export function useOrigin(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => null,
  );
}

/** La dirección completa de la página, sin el `?…` (lo que se comparte). */
export function useCurrentUrl(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => `${window.location.origin}${window.location.pathname}`,
    () => null,
  );
}
