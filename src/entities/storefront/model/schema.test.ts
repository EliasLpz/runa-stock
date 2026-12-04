import { describe, expect, it } from "vitest";
import { conditionBreakdown, isOfferedIn, isPublishedIn } from "./schema";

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

describe("isPublishedIn por calidad (Ajustes 9)", () => {
  const store = (items: Record<string, { published: boolean; priceCents: null }>) => ({
    publishMode: "all" as const,
    items,
    locationId: "tia",
  });
  it("lo marcado para la calidad manda; si no, lo del producto; si no, el modo", () => {
    const items = {
      mouse: { published: false, priceCents: null },
      mouse__parts: { published: true, priceCents: null },
    };
    expect(isPublishedIn(store(items), "mouse", {}, "tia", "parts")).toBe(true);
    expect(isPublishedIn(store(items), "mouse", {}, "tia", "good")).toBe(false);
    expect(isPublishedIn(store({}), "mouse", {}, "tia", "detail")).toBe(true);
  });
});

describe("isOfferedIn (Ajustes 9)", () => {
  it("lo prendido para una calidad sale aunque la tienda no la ofrezca por defecto", () => {
    const store = {
      publishMode: "all" as const,
      locationId: "main",
      conditions: ["good" as const],
      items: { mouse__parts: { published: true, priceCents: null } },
    };
    expect(isOfferedIn(store, "mouse", {}, "main", "parts")).toBe(true);
    expect(isOfferedIn(store, "mouse", {}, "main", "detail")).toBe(false);
    expect(isOfferedIn(store, "mouse", {}, "main", "good")).toBe(true);
  });

  it("Fase 26: lo nuevo siempre se ofrece y se apaga por producto en Existencias", () => {
    const store = {
      publishMode: "all" as const,
      locationId: "main",
      conditions: ["detail" as const],
      items: { funda__new: { published: false, priceCents: null } },
    };
    expect(isOfferedIn(store, "mouse", {}, "main", "new")).toBe(true);
    expect(isOfferedIn(store, "funda", {}, "main", "new")).toBe(false);
    expect(isOfferedIn({ ...store, publishMode: "selected" }, "mouse", {}, "main", "new")).toBe(
      false,
    );
  });
});
