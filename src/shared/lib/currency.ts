/**
 * Soporte multimoneda (Fase 33): capa base en `shared` porque `entities/system-settings`
 * (dónde vive la preferencia del creador) y los documentos públicos de `storefronts`
 * necesitan el mismo tipo/formateador sin crear una dependencia circular entre entidades.
 */
export const CURRENCY_CODES = ["MXN", "USD", "COP", "ARS", "CLP", "PEN", "EUR"] as const;
export type CurrencyCode = (typeof CURRENCY_CODES)[number];

export const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  MXN: "Peso mexicano (MXN)",
  USD: "Dólar estadounidense (USD)",
  COP: "Peso colombiano (COP)",
  ARS: "Peso argentino (ARS)",
  CLP: "Peso chileno (CLP)",
  PEN: "Sol peruano (PEN)",
  EUR: "Euro (EUR)",
};

export const DEFAULT_CURRENCY: CurrencyCode = "MXN";

/** Locale de formateo por moneda: define el símbolo, el orden y el separador decimal/millar
 * (ej. `$1,000.00` en MXN/USD vs `1.000,00 €` en EUR), no el idioma de la interfaz. */
const CURRENCY_LOCALES: Record<CurrencyCode, string> = {
  MXN: "es-MX",
  USD: "en-US",
  COP: "es-CO",
  ARS: "es-AR",
  CLP: "es-CL",
  PEN: "es-PE",
  EUR: "de-DE",
};

const formatterCache = new Map<CurrencyCode, Intl.NumberFormat>();

function getFormatter(currency: CurrencyCode): Intl.NumberFormat {
  let formatter = formatterCache.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat(CURRENCY_LOCALES[currency], {
      style: "currency",
      currency,
      minimumFractionDigits: currency === "CLP" || currency === "COP" ? 0 : 2,
      maximumFractionDigits: currency === "CLP" || currency === "COP" ? 0 : 2,
    });
    formatterCache.set(currency, formatter);
  }
  return formatter;
}

/**
 * El motor de costeo (Fase 2, `calculateHourlyCost`/`calculateProductPricing`/Goal Seek) y
 * el `BudgetTotals`/`ProductPricingBreakdown` que produce son agnósticos a la moneda: solo
 * manejan `number` puros. `currency` es exclusivamente cosmético, resuelto por la capa de
 * UI en el momento de formatear — nunca entra a un cálculo.
 */
export function formatCurrency(value: number, currency: CurrencyCode = DEFAULT_CURRENCY): string {
  return getFormatter(currency).format(Number.isFinite(value) ? value : 0);
}
