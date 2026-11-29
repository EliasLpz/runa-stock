import { describe, expect, it } from "vitest";
import {
  inRange,
  monthBuckets,
  monthPeriod,
  periodLabel,
  periodRange,
  rangePeriod,
  yearPeriod,
} from "./periods";

describe("periodos", () => {
  const now = new Date(2026, 10, 29, 15, 30).getTime();

  it("este mes y el pasado", () => {
    expect(periodRange("month", now).from).toBe(new Date(2026, 10, 1).getTime());
    const last = periodRange("lastMonth", now);
    expect(last).toEqual({
      from: new Date(2026, 9, 1).getTime(),
      to: new Date(2026, 10, 1).getTime(),
    });
    expect(inRange(new Date(2026, 9, 31, 23).getTime(), last)).toBe(true);
    expect(inRange(new Date(2026, 10, 1).getTime(), last)).toBe(false);
  });

  it("en servidor no hay rango", () => {
    expect(periodRange("30", 0)).toEqual({ from: 0, to: 0 });
    expect(inRange(null, periodRange("all", now))).toBe(false);
  });
});

describe("periodos concretos", () => {
  const now = new Date(2026, 10, 29, 15, 30).getTime();

  it("un mes, un año y un rango con los dos días incluidos", () => {
    expect(periodRange(monthPeriod(2026, 1), now)).toEqual({
      from: new Date(2026, 1, 1).getTime(),
      to: new Date(2026, 2, 1).getTime(),
    });
    expect(periodRange(yearPeriod(2025), now)).toEqual({
      from: new Date(2025, 0, 1).getTime(),
      to: new Date(2026, 0, 1).getTime(),
    });
    const range = periodRange(rangePeriod("2026-11-15", "2026-10-01"), now);
    expect(range).toEqual({
      from: new Date(2026, 9, 1).getTime(),
      to: new Date(2026, 10, 16).getTime(),
    });
    expect(periodLabel(monthPeriod(2026, 9))).toBe("octubre 2026");
    expect(periodLabel(rangePeriod("2026-10-01", "2026-11-15"))).toBe("1 oct 2026 – 15 nov 2026");
  });

  it("el año en curso termina hoy, no en diciembre", () => {
    const range = periodRange(yearPeriod(new Date(now).getFullYear()), now);
    const tomorrow = new Date(now);
    tomorrow.setHours(0, 0, 0, 0);
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect(range.to).toBe(tomorrow.getTime());
  });

  it("mes a mes: un bucket por mes, recortado al rango; un solo mes no se desglosa", () => {
    const year = monthBuckets(periodRange(yearPeriod(2025), now));
    expect(year).toHaveLength(12);
    expect(year[0]?.label).toBe("enero 2025");
    const range = monthBuckets(periodRange(rangePeriod("2026-10-20", "2026-11-05"), now));
    expect(range.map((bucket) => bucket.label)).toEqual(["octubre 2026", "noviembre 2026"]);
    expect(range[0]?.from).toBe(new Date(2026, 9, 20).getTime());
    expect(range[1]?.to).toBe(new Date(2026, 10, 6).getTime());
    expect(monthBuckets(periodRange(monthPeriod(2026, 9), now))).toEqual([]);
  });
});
