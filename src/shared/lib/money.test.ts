import { describe, expect, it } from "vitest";
import { centsToInput, centsToPesos, parsePesosInput, pesosToCents, roundCurrency } from "./money";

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

describe("centavos (D-7)", () => {
  it("convierte pesos a centavos sin cola de coma flotante", () => {
    expect(pesosToCents(19.99)).toBe(1999);
    expect(pesosToCents(0.1 + 0.2)).toBe(30);
    expect(centsToPesos(125050)).toBe(1250.5);
  });

  it("lee lo que se captura en el formulario", () => {
    expect(parsePesosInput("$1,250.50")).toBe(125050);
    expect(parsePesosInput(" 300 ")).toBe(30000);
    expect(parsePesosInput("")).toBeNull();
    expect(parsePesosInput("12.345")).toBeNaN();
    expect(parsePesosInput("-5")).toBeNaN();
    expect(parsePesosInput("abc")).toBeNaN();
  });

  it("vuelve a texto de captura", () => {
    expect(centsToInput(125050)).toBe("1250.50");
    expect(centsToInput(null)).toBe("");
  });
});
