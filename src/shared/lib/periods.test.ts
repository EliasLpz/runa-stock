import { describe, expect, it } from "vitest";
import { inRange, periodRange } from "./periods";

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
