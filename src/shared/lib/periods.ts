/** Periodos de los estados de cuenta y reportes (D-9.4: se calcula al vuelo por periodo). */
export const PERIODS = [
  { value: "month", label: "Este mes" },
  { value: "lastMonth", label: "Mes pasado" },
  { value: "30", label: "30 días" },
  { value: "90", label: "90 días" },
  { value: "year", label: "Este año" },
  { value: "all", label: "Todo" },
] as const;
export type Period = (typeof PERIODS)[number]["value"];

const DAY_MS = 24 * 60 * 60 * 1000;

/** `[desde, hasta)` en milisegundos, estable durante el día. `now` 0 (servidor) da `[0, 0)`. */
export function periodRange(period: Period, now: number): { from: number; to: number } {
  if (now === 0) return { from: 0, to: 0 };
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const end = today.getTime() + DAY_MS;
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
  }
}

export function inRange(ms: number | null | undefined, range: { from: number; to: number }) {
  return typeof ms === "number" && ms >= range.from && ms < range.to;
}
