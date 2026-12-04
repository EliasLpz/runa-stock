import { describe, expect, it } from "vitest";
import type { Repair, StockMovement } from "@/entities/inventory";
import type { Sale, SaleCost } from "@/entities/sale";
import {
  branchProfit,
  inventoryByLocation,
  monthlyBreakdown,
  salesBySeller,
  shrinkBySupplier,
  warehouseProfit,
} from "./reports";

function sale(
  id: string,
  locationId: string,
  lines: Sale["lines"],
  extra: Partial<Sale> = {},
): Sale {
  return {
    id,
    folio: id,
    locationId,
    locationName: locationId === "main" ? "Bodega principal" : "Tía",
    origin: "quick",
    originId: null,
    status: "completed",
    customerId: null,
    customerName: null,
    customerPhone: null,
    lines,
    extraLines: [],
    discountCents: 0,
    discountReason: null,
    totalCents: lines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0),
    paidCents: 0,
    payments: [],
    paymentAlert: null,
    onlineCheckout: null,
    pointCharge: null,
    refundLog: [],
    notes: null,
    soldBy: "u1",
    soldByName: "Mamá",
    createdAt: 10,
    cancelledAt: null,
    cancelledByName: null,
    cancelReason: null,
    shareToken: null,
    shareLog: [],
    ...extra,
  };
}

function line(qty: number, unitPriceCents: number, consumption: Array<[number, number]> = []) {
  return {
    lineId: `l${qty}${unitPriceCents}`,
    productId: "cable",
    productName: "Cable",
    condition: "good" as const,
    qty,
    unitIds: [],
    serials: [],
    unitPriceCents,
    refPriceCents: null,
    consumption: consumption.map(([q, price]) => ({
      transferId: "t1",
      lineId: "x",
      qty: q,
      unitIds: [],
      branchPriceCents: price,
      consignment: true,
    })),
  };
}

const sales = [
  sale("s1", "tia", [
    line(3, 35000, [
      [2, 28000],
      [1, 30000],
    ]),
  ]),
  sale("s2", "main", [line(1, 15000)], { soldBy: "u2", soldByName: "Bodega Norte" }),
  sale("s3", "tia", [line(1, 35000, [[1, 28000]])], { status: "cancelled" }),
];

describe("reportes", () => {
  it("el envío va aparte: ni ingreso de producto ni ganancia (Fase 18.4, D-P11)", () => {
    const shipping = {
      lineId: "xs",
      description: "Envío",
      qty: 1,
      unitPriceCents: 9900,
      kind: "shipping" as const,
    };
    const withShipping = [
      sale("e1", "main", [line(1, 15000)], { extraLines: [shipping], totalCents: 24900 }),
      sale("e2", "tia", [line(1, 35000, [[1, 28000]])], {
        extraLines: [shipping],
        totalCents: 44900,
      }),
    ];
    const warehouse = warehouseProfit(withShipping, [], [], { from: 0, to: 100 });
    expect(warehouse.revenueCents).toBe(15000 + 28000);
    expect(warehouse.shippingCents).toBe(9900);
    expect(warehouse.profitCents).toBe(15000 + 28000);
    expect(branchProfit(withShipping)).toEqual([
      expect.objectContaining({
        locationId: "tia",
        revenueCents: 35000,
        profitCents: 7000,
        shippingCents: 9900,
      }),
    ]);
  });

  it("ganancia del punto: precio final − precio a punto", () => {
    expect(branchProfit(sales)).toEqual([
      expect.objectContaining({
        locationId: "tia",
        sales: 1,
        revenueCents: 105000,
        branchCostCents: 86000,
        profitCents: 19000,
      }),
    ]);
  });

  it("ganancia de la bodega: lo cobrado (o el precio a punto) − costo − reparaciones", () => {
    const costs: SaleCost[] = [
      {
        id: "s1",
        locationId: "tia",
        totalCostCents: 30000,
        pending: false,
        createdAt: 10,
        cancelledAt: null,
      },
      {
        id: "s2",
        locationId: "main",
        totalCostCents: 10000,
        pending: true,
        createdAt: 10,
        cancelledAt: null,
      },
    ];
    const repairs = [
      { returnedAt: 50, costCents: 2000 },
      { returnedAt: 500, costCents: 9999 },
    ] as Repair[];
    const result = warehouseProfit(sales, costs, repairs, { from: 0, to: 100 });
    expect(result.revenueCents).toBe(86000 + 15000);
    expect(result.costCents).toBe(40000);
    expect(result.repairsCents).toBe(2000);
    expect(result.profitCents).toBe(101000 - 40000 - 2000);
    expect(result.pendingCost).toBe(true);
    expect(result.rows[0].locationId).toBe("main");
  });

  it("ventas por vendedor sin las canceladas", () => {
    const rows = salesBySeller(sales);
    expect(rows.map((row) => [row.sellerName, row.sales, row.totalCents])).toEqual([
      ["Mamá", 1, 105000],
      ["Bodega Norte", 1, 15000],
    ]);
  });

  it("inventario por ubicación y condición", () => {
    const rows = inventoryByLocation([
      { id: "a", productId: "p", condition: "good", locationId: "tia", qty: 2 },
      { id: "b", productId: "p", condition: "scrap", locationId: "main", qty: 1 },
      { id: "c", productId: "q", condition: "good", locationId: "main", qty: 4 },
      { id: "d", productId: "q", condition: "good", locationId: "papas", qty: 0 },
    ]);
    expect(rows.map((row) => [row.locationId, row.total, row.byCondition.good])).toEqual([
      ["main", 5, 4],
      ["tia", 2, 2],
    ]);
  });

  it("merma por proveedor", () => {
    const movement = (
      id: string,
      type: string,
      productId: string,
      qty: number,
      condition = "good",
    ) => ({ id, type, productId, qty, condition }) as StockMovement;
    const rows = shrinkBySupplier(
      [
        movement("m1", "receive", "cable", 8),
        movement("m2", "receive", "cable", 2, "scrap"),
        movement("m3", "write_off", "cable", 1),
        movement("m4", "receive", "laptop", 1),
      ],
      [{ id: "m3", type: "write_off", productId: "cable", costCents: 5000, at: 1 }],
      (productId) => (productId === "cable" ? "chino" : null),
    );
    expect(rows[0]).toMatchObject({
      supplierId: "chino",
      receivedQty: 10,
      scrapReceivedQty: 2,
      writtenOffQty: 1,
      writeOffCostCents: 5000,
      shrinkPct: 30,
    });
    expect(rows[1]).toMatchObject({ supplierId: null, shrinkPct: 0 });
  });

  it("mes a mes: cada venta en su mes, con o sin costos", () => {
    const buckets = [
      { key: "a", label: "octubre 2026", from: 0, to: 100 },
      { key: "b", label: "noviembre 2026", from: 100, to: 200 },
    ];
    const dated = [
      sale("s1", "main", [line(1, 15000)], { createdAt: 10 }),
      sale("s2", "main", [line(2, 15000)], { createdAt: 150 }),
      sale("s3", "main", [line(1, 15000)], { createdAt: 160, status: "cancelled" }),
    ];
    const costs: SaleCost[] = [
      {
        id: "s1",
        locationId: "main",
        totalCostCents: 5000,
        pending: false,
        createdAt: 10,
        cancelledAt: null,
      },
      {
        id: "s2",
        locationId: "main",
        totalCostCents: 9000,
        pending: false,
        createdAt: 150,
        cancelledAt: null,
      },
    ];
    const repairs = [{ returnedAt: 120, costCents: 1000 }] as Repair[];

    const withCosts = monthlyBreakdown(dated, costs, repairs, buckets, true);
    expect(withCosts.map((row) => [row.sales, row.revenueCents, row.profitCents])).toEqual([
      [1, 15000, 10000],
      [1, 30000, 30000 - 9000 - 1000],
    ]);

    const plain = monthlyBreakdown(dated, [], [], buckets, false);
    expect(plain.map((row) => [row.sales, row.revenueCents, row.costCents])).toEqual([
      [1, 15000, 0],
      [1, 30000, 0],
    ]);
  });
});
