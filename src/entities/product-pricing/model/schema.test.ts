import { describe, expect, it } from "vitest";
import {
  locationPriceFor,
  locationPriceId,
  locationPriceKey,
  priceTiersOf,
  productPricingSchema,
  tieredPrice,
  tiersFloor,
} from "./schema";

describe("precio del punto por condición", () => {
  it("la buena conserva el id de siempre y las demás llevan la condición", () => {
    expect(locationPriceId("plaza", "cable")).toBe("plaza__cable");
    expect(locationPriceId("plaza", "cable", "good")).toBe("plaza__cable");
    expect(locationPriceId("plaza", "cable", "detail")).toBe("plaza__cable__detail");
    expect(locationPriceKey("cable", "parts")).toBe("cable__parts");
  });

  it("cada condición lee sólo su precio", () => {
    const prices = { cable: 12000, cable__detail: 8000 };
    expect(locationPriceFor(prices, "cable")).toBe(12000);
    expect(locationPriceFor(prices, "cable", "detail")).toBe(8000);
    expect(locationPriceFor(prices, "cable", "parts")).toBeNull();
    expect(locationPriceFor(prices, "funda")).toBeNull();
  });
});

describe("tres precios (Fase 27)", () => {
  const tiers = { preferredCents: 9000, wholesaleCents: 8000, wholesaleMinQty: 5 };

  it("sin cliente preferente ni piezas de mayoreo, el de siempre", () => {
    expect(tieredPrice(10000, tiers, { qty: 1 })).toEqual({ cents: 10000, tier: "base" });
  });

  it("cliente preferente: su precio", () => {
    expect(tieredPrice(10000, tiers, { qty: 1, preferred: true })).toEqual({
      cents: 9000,
      tier: "preferred",
    });
  });

  it("desde las piezas del mayoreo: ese precio, aunque sea preferente (gana el más bajo)", () => {
    expect(tieredPrice(10000, tiers, { qty: 4 })).toEqual({ cents: 10000, tier: "base" });
    expect(tieredPrice(10000, tiers, { qty: 5 })).toEqual({ cents: 8000, tier: "wholesale" });
    expect(tieredPrice(10000, tiers, { qty: 5, preferred: true }).tier).toBe("wholesale");
  });

  it("nunca sube el precio: si el de siempre es más bajo, se queda", () => {
    expect(tieredPrice(7000, tiers, { qty: 10, preferred: true })).toEqual({
      cents: 7000,
      tier: "base",
    });
  });

  it("sin precio de siempre, toma el que aplique", () => {
    expect(tieredPrice(null, tiers, { preferred: true })).toEqual({
      cents: 9000,
      tier: "preferred",
    });
  });

  it("documentos de antes (sin mayoreo) se leen sin migración", () => {
    const parsed = productPricingSchema.parse({
      productId: "cable",
      directPriceCents: 9000,
      updatedAt: 1,
      updatedBy: "u",
    });
    expect(priceTiersOf(parsed)).toEqual({
      preferredCents: 9000,
      wholesaleCents: null,
      wholesaleMinQty: null,
    });
  });

  it("el piso es el más bajo de los precios que puso la bodega", () => {
    expect(tiersFloor(tiers)).toBe(8000);
    expect(tiersFloor({ preferredCents: null, wholesaleCents: null, wholesaleMinQty: null })).toBe(
      null,
    );
  });
});
