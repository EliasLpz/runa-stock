/** Periodos de los estados de cuenta y reportes (D-9.4: se calcula al vuelo por periodo). */
export const PERIODS = [
  { value: "month", label: "Este mes" },
  { value: "lastMonth", label: "Mes pasado" },
  { value: "30", label: "30 días" },
  { value: "90", label: "90 días" },
  { value: "year", label: "Este año" },
  { value: "all", label: "Todo" },
] as const;
export type PresetPeriod = (typeof PERIODS)[number]["value"];

/**
 * Además de los atajos, un mes o un año concretos y un rango de fechas (Ajustes 2), codificados
 * como texto para que viajen igual que los atajos: `m:2026-10`, `y:2025`, `r:2026-10-01:2026-11-15`.
 */
export type Period = PresetPeriod | `m:${string}` | `y:${string}` | `r:${string}`;

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

export function monthPeriod(year: number, month: number): Period {
  return `m:${year}-${String(month + 1).padStart(2, "0")}`;
}

export function yearPeriod(year: number): Period {
  return `y:${year}`;
}

/** `from` y `to` como `YYYY-MM-DD`, los dos días incluidos. */
export function rangePeriod(from: string, to: string): Period {
  return from <= to ? `r:${from}:${to}` : `r:${to}:${from}`;
}

function localDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Rango de un periodo concreto (`m:`, `y:`, `r:`), o `null` si no es uno o está mal formado. */
function customRange(period: Period): { from: number; to: number } | null {
  if (period.startsWith("m:")) {
    const match = /^m:(\d{4})-(\d{2})$/.exec(period);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    return {
      from: new Date(year, month, 1).getTime(),
      to: new Date(year, month + 1, 1).getTime(),
    };
  }
  if (period.startsWith("y:")) {
    const year = Number(period.slice(2));
    if (!Number.isInteger(year)) return null;
    return { from: new Date(year, 0, 1).getTime(), to: new Date(year + 1, 0, 1).getTime() };
  }
  if (period.startsWith("r:")) {
    const [from, to] = period.slice(2).split(":");
    const start = localDate(from ?? "");
    const end = localDate(to ?? "");
    if (!start || !end) return null;
    end.setDate(end.getDate() + 1);
    return { from: start.getTime(), to: end.getTime() };
  }
  return null;
}

/** "octubre 2026", "2025", "1 oct – 15 nov 2026"… para enseñar el periodo elegido. */
export function periodLabel(period: Period): string {
  const preset = PERIODS.find((option) => option.value === period);
  if (preset) return preset.label;
  if (period.startsWith("m:")) {
    const [year, month] = period.slice(2).split("-");
    return `${MONTHS[Number(month) - 1] ?? ""} ${year}`;
  }
  if (period.startsWith("y:")) return period.slice(2);
  if (period.startsWith("r:")) {
    const [from, to] = period.slice(2).split(":");
    const format = (value: string | undefined) => {
      const date = localDate(value ?? "");
      return date
        ? `${date.getDate()} ${MONTHS[date.getMonth()]?.slice(0, 3)} ${date.getFullYear()}`
        : "";
    };
    return `${format(from)} – ${format(to)}`;
  }
  return period;
}

/**
 * Meses que toca un rango, para el desglose mes a mes: `[desde, hasta)` de cada uno, recortado al
 * rango. Vacío si el rango cabe en un solo mes (no hay nada que desglosar).
 */
export function monthBuckets(range: { from: number; to: number }) {
  if (range.to <= range.from) return [];
  const buckets: Array<{ key: string; label: string; from: number; to: number }> = [];
  const cursor = new Date(range.from);
  cursor.setDate(1);
  cursor.setHours(0, 0, 0, 0);
  while (cursor.getTime() < range.to) {
    const start = cursor.getTime();
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    buckets.push({
      key: `${cursor.getFullYear()}-${cursor.getMonth()}`,
      label: `${MONTHS[cursor.getMonth()]} ${cursor.getFullYear()}`,
      from: Math.max(start, range.from),
      to: Math.min(next.getTime(), range.to),
    });
    cursor.setTime(next.getTime());
  }
  return buckets.length > 1 ? buckets : [];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** `[desde, hasta)` en milisegundos, estable durante el día. `now` 0 (servidor) da `[0, 0)`. */
export function periodRange(period: Period, now: number): { from: number; to: number } {
  if (now === 0) return { from: 0, to: 0 };
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const end = today.getTime() + DAY_MS;
  const custom = customRange(period);
  // El año o el mes en curso terminan hoy: los meses por venir no tienen nada que contar.
  if (custom) return { from: custom.from, to: Math.max(custom.from, Math.min(custom.to, end)) };
  switch (period) {
    case "month":
      return { from: new Date(today.getFullYear(), today.getMonth(), 1).getTime(), to: end };
    case "lastMonth":
      return {
        from: new Date(today.getFullYear(), today.getMonth() - 1, 1).getTime(),
        to: new Date(today.getFullYear(), today.getMonth(), 1).getTime(),
      };
    case "30":
      return { from: end - 30 * DAY_MS, to: end };
    case "90":
      return { from: end - 90 * DAY_MS, to: end };
    case "year":
      return { from: new Date(today.getFullYear(), 0, 1).getTime(), to: end };
    case "all":
      return { from: 1, to: end };
    default:
      // Un periodo concreto mal formado (p. ej. a medio escribir) cae en "este mes".
      return { from: new Date(today.getFullYear(), today.getMonth(), 1).getTime(), to: end };
  }
}

export function inRange(ms: number | null | undefined, range: { from: number; to: number }) {
  return typeof ms === "number" && ms >= range.from && ms < range.to;
}
