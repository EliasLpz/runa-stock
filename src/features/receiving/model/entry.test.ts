import { describe, expect, it } from "vitest";
import { draftPieces, draftsToLines, splitSerials, type EntryDraft } from "./entry";

const base: EntryDraft = {
  key: "a",
  productId: "cable",
  serialized: false,
  condition: "good",
  qty: "3",
  serials: "",
  cost: "",
};

describe("entrada de inventario", () => {
  it("series por renglón, coma o espacio, sin repetir", () => {
    expect(splitSerials("A1\nA2, A3  A1")).toEqual(["A1", "A2", "A3"]);
    expect(draftPieces({ ...base, serialized: true, serials: "A1\nA2" })).toBe(2);
  });

  it("costo vacío es desconocido; costo en pesos pasa a centavos", () => {
    const { lines, error } = draftsToLines(
      [
        base,
        {
          ...base,
          key: "b",
          productId: "laptop",
          serialized: true,
          serials: "S1 S2",
          cost: "1,250.50",
        },
      ],
      (id) => id,
    );
    expect(error).toBeNull();
    expect(lines).toEqual([
      { productId: "cable", condition: "good", qty: 3, serials: [], unitCostCents: null },
      {
        productId: "laptop",
        condition: "good",
        qty: 1,
        serials: ["S1", "S2"],
        unitCostCents: 125050,
      },
    ]);
  });

  it("avisa lo que falta", () => {
    expect(draftsToLines([{ ...base, qty: "0" }], () => "Cable").error).toContain("cantidad");
    expect(draftsToLines([{ ...base, serialized: true }], () => "Laptop").error).toContain(
      "series",
    );
    expect(draftsToLines([{ ...base, cost: "abc" }], () => "Cable").error).toContain("Costo");
    expect(draftsToLines([], () => "").error).toContain("al menos");
  });
});
