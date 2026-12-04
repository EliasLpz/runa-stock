import { describe, expect, it } from "vitest";
import {
  orderProfitability,
  productProfitability,
  revenuePerPiece,
  supplierRanking,
  type ProfitOrder,
} from "./profitability";

const order: ProfitOrder = {
  orderId: "o1",
  folio: "OC-0001",
  supplierId: "steren",
  purchasedAt: 10,
  paidCents: 400_000,
  lines: [
    { lineId: "caja", kind: "bundle", label: "Caja Steren", productId: null, costCents: 300_000 },
    { lineId: "lap", kind: "item", label: "", productId: "laptop", costCents: 100_000 },
  ],
};

const facts = {
  sold: [
    {
      orderId: "o1",
      lineId: "caja",
      productId: "cable",
      qty: 4,
      revenueCents: 80_000,
      costCents: 40_000,
    },
    {
      orderId: "o1",
      lineId: "lap",
      productId: "laptop",
      qty: 1,
      revenueCents: 150_000,
      costCents: 100_000,
    },
  ],
  remaining: [
    { orderId: "o1", lineId: "caja", productId: "cable", qty: 6, projectedCents: 120_000 },
    { orderId: "o1", lineId: "caja", productId: "mouse", qty: 2, projectedCents: null },
  ],
  received: [
    { orderId: "o1", lineId: "caja", qty: 14, scrapQty: 2 },
    { orderId: "o1", lineId: "lap", qty: 1, scrapQty: 0 },
  ],
  repairs: [{ orderId: "o1", lineId: "lap", cents: 10_000 }],
};

describe("rentabilidad por compra y caja", () => {
  it("recuperado, por recuperar, proyección y merma", () => {
    const [result] = orderProfitability([order], facts);
    expect(result).toMatchObject({
      paidCents: 400_000,
      recoveredCents: 230_000,
      repairsCents: 10_000,
      resultCents: -180_000,
      toRecoverCents: 180_000,
      remainingQty: 8,
      projectedCents: 120_000,
      unpricedQty: 2,
      projectedResultCents: -60_000,
      open: true,
    });
    expect(result.scrapRate).toBeCloseTo(2 / 15);
    expect(result.bundles).toHaveLength(1);
    expect(result.bundles[0]).toMatchObject({
      label: "Caja Steren",
      paidCents: 300_000,
      recoveredCents: 80_000,
      repairsCents: 0,
      resultCents: -220_000,
      projectedResultCents: -100_000,
    });
  });

  it("sin stock queda cerrada y con su resultado final", () => {
    const [result] = orderProfitability([order], { ...facts, remaining: [] });
    expect(result.open).toBe(false);
    expect(result.projectedResultCents).toBe(result.resultCents);
  });
});

describe("rentabilidad por producto", () => {
  it("margen real y sugerencia de subir precio sin cambiar nada", () => {
    const rows = productProfitability(
      [
        { productId: "cable", avgCostCents: 10_000, directPriceCents: 20_000 },
        { productId: "laptop", avgCostCents: 100_000, directPriceCents: 105_000 },
        { productId: "mouse", avgCostCents: null, directPriceCents: null },
      ],
      [
        ...facts.sold,
        {
          orderId: "o2",
          lineId: "x",
          productId: "laptop",
          qty: 1,
          revenueCents: 90_000,
          costCents: 100_000,
        },
      ],
    );
    const laptop = rows.find((row) => row.productId === "laptop")!;
    expect(laptop.soldQty).toBe(2);
    expect(laptop.marginCents).toBe(40_000);
    expect(laptop.directMarginRate).toBeCloseTo(5_000 / 105_000);
    expect(laptop.suggestion).toContain("precio preferente");
    const cable = rows.find((row) => row.productId === "cable")!;
    expect(cable.marginRate).toBeCloseTo(0.5);
    expect(cable.suggestion).toBeNull();
    expect(rows.some((row) => row.productId === "mouse")).toBe(false);
  });
});

describe("ranking de proveedores", () => {
  it("ordena por resultado proyectado sobre lo invertido", () => {
    const good: ProfitOrder = {
      ...order,
      orderId: "o2",
      supplierId: "bueno",
      paidCents: 50_000,
      lines: [],
    };
    const orders = orderProfitability([order, good], {
      ...facts,
      sold: [
        ...facts.sold,
        {
          orderId: "o2",
          lineId: "z",
          productId: "x",
          qty: 1,
          revenueCents: 80_000,
          costCents: 50_000,
        },
      ],
    });
    // La línea "z" no es de la orden: no cuenta (sólo lo que la orden trae).
    expect(orders.find((row) => row.orderId === "o2")?.recoveredCents).toBe(0);
    const ranking = supplierRanking(orders);
    expect(ranking.map((row) => row.supplierId)).toEqual(["steren", "bueno"]);
    expect(ranking[0].scrapRate).toBeCloseTo(2 / 15);
  });
});

describe("ingreso por pieza (D-10.1)", () => {
  it("en la principal el precio con su descuento; en un punto el precio a punto", () => {
    expect(
      revenuePerPiece({
        atMain: true,
        unitPriceCents: 10_000,
        refPriceCents: null,
        consumption: [],
        discountRate: 0.1,
      }),
    ).toBe(9_000);
    expect(
      revenuePerPiece({
        atMain: false,
        unitPriceCents: 15_000,
        refPriceCents: 11_000,
        consumption: [
          { qty: 1, branchPriceCents: 10_000 },
          { qty: 1, branchPriceCents: 12_000 },
        ],
        discountRate: 0,
      }),
    ).toBe(11_000);
    expect(
      revenuePerPiece({
        atMain: false,
        unitPriceCents: 15_000,
        refPriceCents: 11_000,
        consumption: [],
        discountRate: 0,
      }),
    ).toBe(11_000);
  });
});
