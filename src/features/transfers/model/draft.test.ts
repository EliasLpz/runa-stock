import { describe, expect, it } from "vitest";
import { draftToLines, draftTotalCents, type DraftLine } from "./draft";

function line(overrides: Partial<DraftLine> = {}): DraftLine {
  return {
    key: "k",
    productId: "cable",
    productName: "Cable",
    condition: "good",
    serialized: false,
    available: 5,
    unitOptions: [],
    unitIds: [],
    qty: "3",
    price: "280",
    priceTouched: false,
    ...overrides,
  };
}

describe("borrador de asignación", () => {
  it("convierte filas en líneas con centavos y cuenta el total", () => {
    const lines = [
      line(),
      line({ key: "l", productId: "laptop", serialized: true, unitIds: ["u1"], price: "6000" }),
    ];
    expect(draftToLines(lines)).toEqual([
      { productId: "cable", condition: "good", qty: 3, unitIds: [], branchPriceCents: 28000 },
      { productId: "laptop", condition: "good", qty: 1, unitIds: ["u1"], branchPriceCents: 600000 },
    ]);
    expect(draftTotalCents(lines)).toBe(684000);
  });

  it("rechaza filas incompletas: más de lo que hay, sin series o sin precio", () => {
    expect(draftToLines([line({ qty: "6" })])).toBeNull();
    expect(draftToLines([line({ serialized: true })])).toBeNull();
    expect(draftToLines([line({ price: "" })])).toBeNull();
    expect(draftToLines([])).toBeNull();
  });
});
