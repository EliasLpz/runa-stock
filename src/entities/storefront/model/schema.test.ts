import { describe, expect, it } from "vitest";
import { conditionBreakdown, isPublishedIn } from "./schema";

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

describe("isPublishedIn (séptima tanda: cada lugar en su pantalla)", () => {
  const store = (publishMode: "all" | "selected", items = {}, locationId = "main") => ({
    publishMode,
    items,
    locationId,
  });

  it("lo marcado manda; sin marcar decide el modo", () => {
    expect(isPublishedIn(store("all"), "a", {})).toBe(true);
    expect(isPublishedIn(store("selected"), "a", {})).toBe(false);
    expect(
      isPublishedIn(store("all", { a: { published: false, priceCents: null } }), "a", {}),
    ).toBe(false);
    expect(
      isPublishedIn(store("selected", { a: { published: true, priceCents: null } }), "a", {}),
    ).toBe(true);
  });

  it("lo apagado en el catálogo de antes sólo oculta en la principal", () => {
    const hidden = { onlineVisible: false };
    expect(isPublishedIn(store("all"), "a", hidden)).toBe(false);
    expect(isPublishedIn(store("all", {}, "tia"), "a", hidden)).toBe(true);
    expect(isPublishedIn(null, "a", hidden, "tia")).toBe(true);
    expect(
      isPublishedIn(store("all", { a: { published: true, priceCents: null } }), "a", hidden),
    ).toBe(true);
  });
});
