import { describe, expect, it } from "vitest";
import { allocateBundleCost, takeFromLayer, type AllocationPiece } from "./allocate-cost";

function sum(costs: Record<string, number>): number {
  return Object.values(costs).reduce((total, value) => total + value, 0);
}

describe("allocateBundleCost (D-4.2)", () => {
  it("reparte en proporción al precio público y cuadra exacto", () => {
    const pieces: AllocationPiece[] = [
      { key: "cable", qty: 3, weightCents: 10000, scrap: false },
      { key: "bocina", qty: 1, weightCents: 70000, scrap: false },
    ];
    const result = allocateBundleCost(300000, pieces);
    // 3×100 = 300 y 700 → 30 % y 70 %
    expect(result.costs).toEqual({ cable: 90000, bocina: 210000 });
    expect(sum(result.costs)).toBe(300000);
  });

  it("la merma va a $0 y su costo lo absorben las vendibles", () => {
    const result = allocateBundleCost(100000, [
      { key: "a", qty: 1, weightCents: 50000, scrap: false },
      { key: "roto", qty: 2, weightCents: 50000, scrap: true },
    ]);
    expect(result.costs).toEqual({ a: 100000, roto: 0 });
  });

  it("el sobrante de centavos va a la pieza de mayor valor", () => {
    const result = allocateBundleCost(1000, [
      { key: "a", qty: 1, weightCents: 100, scrap: false },
      { key: "b", qty: 1, weightCents: 100, scrap: false },
      { key: "c", qty: 1, weightCents: 200, scrap: false },
    ]);
    expect(result.costs).toEqual({ a: 250, b: 250, c: 500 });
    const odd = allocateBundleCost(1001, [
      { key: "a", qty: 1, weightCents: 100, scrap: false },
      { key: "b", qty: 2, weightCents: 300, scrap: false },
    ]);
    expect(sum(odd.costs)).toBe(1001);
    expect(odd.costs.b).toBeGreaterThan(odd.costs.a);
  });

  it("una pieza sin precio usa el promedio de la caja y avisa", () => {
    const result = allocateBundleCost(30000, [
      { key: "a", qty: 1, weightCents: 10000, scrap: false },
      { key: "b", qty: 1, weightCents: 30000, scrap: false },
      { key: "sin", qty: 1, weightCents: null, scrap: false },
    ]);
    expect(result.missingPriceKeys).toEqual(["sin"]);
    // promedio 20000 → pesos 1:3:2
    expect(result.costs).toEqual({ a: 5000, b: 15000, sin: 10000 });
  });

  it("sin ningún precio, partes iguales por pieza", () => {
    const result = allocateBundleCost(900, [
      { key: "a", qty: 2, weightCents: null, scrap: false },
      { key: "b", qty: 1, weightCents: 0, scrap: false },
    ]);
    expect(result.costs).toEqual({ a: 600, b: 300 });
  });

  it("todo merma: nadie absorbe el costo y se reporta como no asignado", () => {
    const result = allocateBundleCost(5000, [{ key: "x", qty: 4, weightCents: 100, scrap: true }]);
    expect(result.costs).toEqual({ x: 0 });
    expect(result.unallocatedCents).toBe(5000);
  });

  it("no se desborda con cajas grandes", () => {
    const result = allocateBundleCost(999_999_999, [
      { key: "a", qty: 5000, weightCents: 9_999_999, scrap: false },
      { key: "b", qty: 7, weightCents: 3, scrap: false },
    ]);
    expect(sum(result.costs)).toBe(999_999_999);
  });
});

describe("takeFromLayer", () => {
  it("vender de a poco deja la capa en cero exacto", () => {
    let cents = 1000;
    let qty = 3;
    let taken = 0;
    for (const step of [1, 1, 1]) {
      const cost = takeFromLayer(cents, qty, step);
      taken += cost;
      cents -= cost;
      qty -= step;
    }
    expect(taken).toBe(1000);
    expect(cents).toBe(0);
  });
});
