import { describe, expect, it } from "vitest";
import type { Listing } from "@/entities/storefront";
import { addToCart, cartCount, cartTotal, reconcileCart, setQty, toTicketLines } from "./cart";

function listing(productId: string, qty: number, priceCents: number | null = 10000): Listing {
  return {
    id: productId,
    storefrontId: "w__main",
    productId,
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
    expect(setQty(lines, "cable", 0).map((line) => line.productId)).toEqual(["funda"]);
    expect(addToCart([], listing("agotado", 0))).toEqual([]);
  });

  it("se ajusta a la vitrina de hoy y se vuelve líneas de ticket", () => {
    const lines = addToCart(addToCart([], listing("cable", 5)), listing("funda", 1));
    const fixed = reconcileCart(setQty(lines, "cable", 4), [listing("cable", 3, 9000)]);
    expect(fixed).toEqual([
      { productId: "cable", name: "cable", priceCents: 9000, qty: 3, max: 3 },
    ]);
    expect(toTicketLines(fixed)).toEqual([
      { productId: "cable", name: "cable", qty: 3, priceCents: 9000 },
    ]);
  });
});
