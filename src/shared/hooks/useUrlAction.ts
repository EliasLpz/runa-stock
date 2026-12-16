"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Parámetro con el que un acceso directo pide abrir un diálogo al llegar (`?accion=entrada`). */
export const ACTION_PARAM = "accion";

/**
 * Acceso directo por URL (Fase 28, "Ir a…" e Inicio): `requested` mientras la URL trae
 * `?accion={name}`; `clear` lo quita sin agregar historial. El diálogo se abre DERIVADO de la URL
 * (sin efecto que copie a estado), así que sirve aunque se monte después de cargar los datos y
 * aunque ya estuvieras en la pantalla.
 */
export function useUrlAction(name: string): { requested: boolean; clear: () => void } {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const requested = params.get(ACTION_PARAM) === name;

  function clear() {
    const next = new URLSearchParams(params.toString());
    next.delete(ACTION_PARAM);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return { requested, clear };
}
