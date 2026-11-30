import { DEFAULT_CURRENCY, formatCurrency, type CurrencyCode } from "./currency";

export { formatCurrency };

export function formatGrams(value: number): string {
  return `${(Number.isFinite(value) ? value : 0).toLocaleString("es-MX", {
    maximumFractionDigits: 1,
  })}g`;
}

export function formatHours(value: number): string {
  const safeValue = Number.isFinite(value) ? Math.max(value, 0) : 0;
  const hours = Math.floor(safeValue);
  const minutes = Math.round((safeValue - hours) * 60);
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

/**
 * Un porcentaje con TODOS los decimales que de verdad va a tomar el campo (FIX-1953).
 *
 * `formatPercent` corta en un decimal, que es lo correcto para leer un margen de un vistazo y
 * equivocado para el resultado de Goal Seek: ahi el numero no se lee, **se aplica**. El dialogo
 * prometia «44.8 %» y el formulario recibia `44.7696`, asi que quien acababa de aceptar veia
 * cambiar el numero por su cuenta. Los cuatro decimales existen por la FIX-2512 —con dos, un
 * objetivo de $300.00 cerraba en $299.99— asi que la salida no es recortarlos, es enseñarlos.
 */
export function formatExactPercent(value: number, maximumFractionDigits = 4): string {
  return `${(Number.isFinite(value) ? value : 0).toLocaleString("es-MX", {
    maximumFractionDigits,
  })}%`;
}

export function formatPercent(value: number): string {
  return `${(Number.isFinite(value) ? value : 0).toLocaleString("es-MX", {
    maximumFractionDigits: 1,
  })}%`;
}

/** Centavos enteros (D-7) → moneda. */
export function formatCents(cents: number, currency: CurrencyCode = DEFAULT_CURRENCY): string {
  return formatCurrency(Number.isFinite(cents) ? Math.trunc(cents) / 100 : 0, currency);
}
