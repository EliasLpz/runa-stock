import { beforeEach, describe, expect, it } from "vitest";
import { consumeRateSlot, resetRateLimits } from "./rate-limit";

describe("consumeRateSlot", () => {
  beforeEach(() => resetRateLimits());

  it("deja pasar hasta el límite y luego dice cuánto esperar", () => {
    expect(consumeRateSlot("a", 2, 1000, 0).allowed).toBe(true);
    expect(consumeRateSlot("a", 2, 1000, 100).allowed).toBe(true);
    const third = consumeRateSlot("a", 2, 1000, 200);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterMs).toBe(800);
    expect(consumeRateSlot("b", 2, 1000, 200).allowed).toBe(true);
  });

  it("libera la ventana con el tiempo", () => {
    consumeRateSlot("a", 1, 1000, 0);
    expect(consumeRateSlot("a", 1, 1000, 500).allowed).toBe(false);
    expect(consumeRateSlot("a", 1, 1000, 1001).allowed).toBe(true);
  });
});
