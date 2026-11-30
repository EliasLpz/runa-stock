import { describe, expect, it } from "vitest";
import type { Listing } from "@/entities/storefront";
import { addToCart, cartCount, cartTotal, reconcileCart, setQty, toTicketLines } from "./cart";

function listing(
  productId: string,
  qty: number,
  priceCents: number | null = 10000,
  condition: Listing["condition"] = "good",
): Listing {
  return {
    id: `${productId}__${condition}`,
    storefrontId: "w__main",
    productId,
    condition,
    name: productId,
    category: null,
    image: null,
    qty,
    detailQty: 0,
    conditionQty: {},
    priceCents,
    publicPriceCents: null,
    published: true,
  };
}

describe("carrito de la tienda", () => {
  it("suma sin pasar de lo que hay y quita en cero", () => {
    let lines = addToCart([], listing("cable", 2));
    lines = addToCart(lines, listing("cable", 2));
    lines = addToCart(lines, listing("cable", 2));
    expect(lines[0].qty).toBe(2);
    lines = addToCart(lines, listing("funda", 5, null));
    expect(cartCount(lines)).toBe(3);
    expect(cartTotal(lines)).toBe(20000);
    expect(setQty(lines, "cable__good", 0).map((line) => line.productId)).toEqual(["funda"]);
    expect(addToCart([], listing("agotado", 0))).toEqual([]);
  });

  it("se ajusta a la vitrina de hoy y se vuelve líneas de ticket", () => {
    const lines = addToCart(addToCart([], listing("cable", 5)), listing("funda", 1));
    const fixed = reconcileCart(setQty(lines, "cable__good", 4), [listing("cable", 3, 9000)]);
    expect(fixed).toEqual([
      {
        key: "cable__good",
        productId: "cable",
        condition: "good",
        name: "cable",
        priceCents: 9000,
        qty: 3,
        max: 3,
      },
    ]);
    expect(toTicketLines(fixed)).toEqual([
      { productId: "cable", name: "cable", qty: 3, priceCents: 9000, condition: "good" },
    ]);
  });

  it("el mismo producto en dos calidades son dos líneas con su precio (Ajustes 9)", () => {
    let lines = addToCart([], listing("mouse", 2, 30000));
    lines = addToCart(lines, listing("mouse", 1, 8000, "parts"));
    lines = addToCart(lines, listing("mouse", 1, 8000, "parts"));
    expect(lines.map((line) => [line.condition, line.qty, line.priceCents])).toEqual([
      ["good", 1, 30000],
      ["parts", 1, 8000],
    ]);
    expect(toTicketLines(lines).map((line) => line.condition)).toEqual(["good", "parts"]);
  });
});
