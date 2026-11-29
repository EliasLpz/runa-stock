import { describe, expect, it } from "vitest";
import { roundCurrency } from "./money";

describe("roundCurrency", () => {
  it("recorta la cola de coma flotante que el motor arrastra", () => {
    // El caso literal del reporte: el precio objetivo era $700 y el ticket lo copiaba asi.
    expect(roundCurrency(699.9999944)).toBe(700);
  });

  it("redondea al centavo mas cercano", () => {
    expect(roundCurrency(12.344)).toBe(12.34);
    expect(roundCurrency(12.346)).toBe(12.35);
  });

  it("no inventa decimales donde no los hay", () => {
    expect(roundCurrency(0)).toBe(0);
    expect(roundCurrency(150)).toBe(150);
  });

  it("un valor no finito vale cero y no `NaN`", () => {
    // Una division entre cero aguas arriba no puede convertirse en un precio ilegible.
    expect(roundCurrency(Number.NaN)).toBe(0);
    expect(roundCurrency(Number.POSITIVE_INFINITY)).toBe(0);
  });
});
