import { describe, expect, it } from "vitest";
import type { StockEntry } from "@/entities/inventory";
import type { PurchaseOrder } from "@/entities/purchase-order";
import type { Sale } from "@/entities/sale";
import { lowStock, ordersToReceive, pendingUnits, summarizeSales } from "./dashboard";

const entry = (
  productId: string,
  locationId: string,
  condition: StockEntry["condition"],
  qty: number,
) =>
  ({
    id: `${productId}-${locationId}-${condition}`,
    productId,
    locationId,
    condition,
    qty,
  }) as StockEntry;

const isStock = (id: string) => !id.startsWith("repair:") && id !== "written_off";

describe("lowStock", () => {
  it("suma lo vendible de todas las ubicaciones y deja fuera lo que no se vende", () => {
    const stock = [
      entry("a", "main", "good", 1),
      entry("a", "p1", "detail", 1),
      entry("a", "main", "scrap", 10),
      entry("b", "main", "good", 20),
      entry("c", "main", "good", 0),
      entry("d", "repair:s1", "good", 1),
    ];
    expect(lowStock(stock, isStock, null)).toEqual([
      { productId: "c", qty: 0 },
      { productId: "a", qty: 2 },
    ]);
  });

  it("en un punto sólo mira su ubicación", () => {
    const stock = [entry("a", "main", "good", 1), entry("a", "p1", "good", 9)];
    expect(lowStock(stock, isStock, ["p1"])).toEqual([]);
    expect(lowStock(stock, isStock, ["main"])).toEqual([{ productId: "a", qty: 1 }]);
  });
});

describe("summarizeSales", () => {
  it("cuenta sólo ventas completadas desde la fecha", () => {
    const sales = [
      { status: "completed", createdAt: 10, totalCents: 500 },
      { status: "completed", createdAt: 5, totalCents: 700 },
      { status: "cancelled", createdAt: 20, totalCents: 900 },
    ] as Sale[];
    expect(summarizeSales(sales, 8)).toEqual({ count: 1, totalCents: 500 });
  });
});

describe("órdenes por recibir", () => {
  it("deja fuera las cerradas y cuenta las piezas que faltan", () => {
    const order = (id: string, status: PurchaseOrder["status"], purchasedAt: number) =>
      ({
        id,
        status,
        purchasedAt,
        lines: [
          { qty: 5, receivedQty: 2 },
          { qty: null, receivedQty: 0 },
        ],
      }) as PurchaseOrder;
    const orders = [order("x", "closed", 1), order("y", "receiving", 3), order("z", "draft", 2)];
    expect(ordersToReceive(orders).map((o) => o.id)).toEqual(["z", "y"]);
    expect(pendingUnits(orders[1])).toBe(3);
  });
});
