"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Cada cuánto se vuelve a preguntar y cuántas veces (2 minutos en total). */
const EVERY_MS = 5_000;
const MAX_TRIES = 24;

/**
 * Vuelve a pedir la página mientras Mercado Pago confirma un pago que dijo aprobado o en proceso.
 * Antes era un `<meta refresh>` sin fin: quien regresaba sin pagar se quedaba ciclado (Elias,
 * 2-dic-2026). Ahora se rinde a los 2 minutos y lo dice.
 */
export function OrderAutoRefresh({ slowText }: { slowText: string }) {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  const gaveUp = tries >= MAX_TRIES;

  useEffect(() => {
    if (gaveUp) return;
    const timer = window.setTimeout(() => {
      router.refresh();
      setTries((value) => value + 1);
    }, EVERY_MS);
    return () => window.clearTimeout(timer);
  }, [gaveUp, router, tries]);

  return gaveUp ? <p className="text-sm text-muted-foreground">{slowText}</p> : null;
}
