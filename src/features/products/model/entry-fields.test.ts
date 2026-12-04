import { describe, expect, it } from "vitest";
import { parseEntryFields } from "./entry-fields";

describe("parseEntryFields", () => {
  it("vacío no es error: se llena después", () => {
    expect(parseEntryFields("", "", false)).toEqual({ entry: { unitCostCents: null, qty: null } });
  });

  it("lee costo en pesos y piezas", () => {
    expect(parseEntryFields("4,500.50", "3", false)).toEqual({
      entry: { unitCostCents: 450050, qty: 3 },
    });
  });

  it("por unidad en una entrada ignora las piezas (salen de las series)", () => {
    expect(parseEntryFields("100", "5", true)).toEqual({
      entry: { unitCostCents: 10000, qty: null },
    });
  });

  it("avisa si el costo o las piezas no se entienden", () => {
    expect(parseEntryFields("abc", "", false).error).toBeDefined();
    expect(parseEntryFields("", "0", false).error).toBeDefined();
    expect(parseEntryFields("", "1.5", false).error).toBeDefined();
  });
});
