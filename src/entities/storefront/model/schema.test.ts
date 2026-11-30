import { describe, expect, it } from "vitest";
import { conditionBreakdown } from "./schema";

describe("desglose de condiciones en la tienda", () => {
  it("aclara lo que no es bueno, en orden", () => {
    expect(
      conditionBreakdown({ conditionQty: { parts: 3, good: 2, detail: 1 }, detailQty: 1 }),
    ).toEqual([
      { qty: 1, text: "con detalle" },
      { qty: 3, text: "para piezas" },
    ]);
  });

  it("lo armado antes del desglose sigue diciendo cuántas con detalle", () => {
    expect(conditionBreakdown({ conditionQty: {}, detailQty: 2 })).toEqual([
      { qty: 2, text: "con detalle" },
    ]);
    expect(conditionBreakdown({ conditionQty: { good: 4 }, detailQty: 0 })).toEqual([]);
  });
});
