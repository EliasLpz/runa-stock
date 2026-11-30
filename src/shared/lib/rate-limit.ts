/**
 * Límite de ritmo en memoria, por llave y ventana deslizante (patrón de Runa Forge). Vive en la
 * instancia del servidor: con varias instancias cada una cuenta lo suyo, que basta para frenar un
 * abuso evidente sin agregar una colección que pagar por lectura.
 */
const hits = new Map<string, number[]>();
const MAX_TRACKED_KEYS = 5_000;

export type RateLimitResult = { allowed: boolean; retryAfterMs: number };

export function consumeRateSlot(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now(),
): RateLimitResult {
  if (hits.size > MAX_TRACKED_KEYS) {
    for (const [stored, timestamps] of hits) {
      if (timestamps.every((timestamp) => timestamp <= now - windowMs)) hits.delete(stored);
    }
  }
  const recent = (hits.get(key) ?? []).filter((timestamp) => timestamp > now - windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return { allowed: false, retryAfterMs: (recent[0] ?? now) + windowMs - now };
  }
  recent.push(now);
  hits.set(key, recent);
  return { allowed: true, retryAfterMs: 0 };
}

/** Sólo para pruebas: el `Map` es estado de módulo y sobrevive entre casos. */
export function resetRateLimits(): void {
  hits.clear();
}
