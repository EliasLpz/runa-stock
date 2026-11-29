"use client";

import { useSyncExternalStore } from "react";
import type { Listing } from "@/entities/storefront";
import { reconcileCart, type StoreCartLine } from "../model/cart";

const listeners = new Set<() => void>();
/** Respaldo en memoria cuando el navegador no deja guardar (modo privado, almacenamiento lleno). */
const memory = new Map<string, string>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readRaw(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? memory.get(key) ?? "[]";
  } catch {
    return memory.get(key) ?? "[]";
  }
}

function parse(raw: string): StoreCartLine[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? (value as StoreCartLine[]) : [];
  } catch {
    return [];
  }
}

/**
 * Carrito de una tienda guardado en el navegador del visitante (comodidad: si se pierde, no pasa
 * nada). Siempre se ajusta a la vitrina de hoy. En el servidor se renderiza vacío.
 */
export function useStoreCart(storefrontId: string, listings: Listing[]) {
  const key = `runa-store-cart:${storefrontId}`;
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => "[]",
  );
  const lines = reconcileCart(parse(raw), listings);

  function update(next: StoreCartLine[]) {
    const value = JSON.stringify(next);
    memory.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Sin almacenamiento: queda en memoria mientras dure la página.
    }
    listeners.forEach((listener) => listener());
  }

  return { lines, update, clear: () => update([]) };
}
