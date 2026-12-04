import { describe, expect, it } from "vitest";
import type { StockEntry, Unit } from "@/entities/inventory";
import {
  addProduct,
  addScanned,
  belowReference,
  cartLineProfit,
  cartProfit,
  cartToLines,
  cartTotalCents,
  changeLineCondition,
  repriceLines,
  sellableConditions,
  type SellContext,
} from "./cart";

function unit(id: string, serial: string): Unit {
  return {
    id,
    productId: "laptop",
    serial,
    condition: "good",
    locationId: "tia",
    purchaseOrderId: null,
    lineId: null,
    status: "in_stock",
    receivedAt: 1,
  };
}

const stock: StockEntry[] = [
  { id: "cable__good__tia", productId: "cable", condition: "good", locationId: "tia", qty: 2 },
  {
    id: "cable__minor__tia",
    productId: "cable",
    condition: "detail",
    locationId: "tia",
    qty: 1,
  },
];

const context: SellContext = {
  productsById: {
    cable: {
      id: "cable",
      name: "Cable",
      serialized: false,
      barcodes: ["750100"],
      publicPriceCents: 35000,
    },
    laptop: {
      id: "laptop",
      name: "Laptop",
      serialized: true,
      barcodes: ["750200"],
      publicPriceCents: 900000,
    },
  },
  stock,
  units: [unit("u1", "5CD1"), unit("u2", "5CD2")],
  price: (productId) =>
    productId === "cable"
      ? { suggestedCents: 35000, refCents: 28000, costCents: 28000 }
      : { suggestedCents: 900000, refCents: 600000, costCents: null },
};

describe("carrito", () => {
  it("escanear suma piezas y pasa a la siguiente condición al agotarse", () => {
    let lines = addScanned([], context, "750100").lines;
    lines = addScanned(lines, context, "750100").lines;
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ qty: "2", price: "350.00", refPriceCents: 28000 });
    lines = addScanned(lines, context, "750100").lines;
    expect(lines.map((line) => line.condition)).toEqual(["good", "detail"]);
    const done = addProduct(lines, context, "cable");
    expect(done.error).toBe("No queda “Cable” aquí");
  });

  it("series por serie o por código del producto, sin repetir", () => {
    let lines = addScanned([], context, "5CD2").lines;
    lines = addScanned(lines, context, "750200").lines;
    expect(lines[0].unitIds).toEqual(["u2", "u1"]);
    expect(addScanned(lines, context, "5CD1").error).toBe("La serie 5CD1 ya está en la venta");
    expect(addScanned(lines, context, "nada").error).toBe("No encontré nada con “nada” aquí");
  });

  it("total, líneas para la ruta y aviso bajo referencia", () => {
    const lines = addScanned(addScanned([], context, "750100").lines, context, "5CD1").lines;
    expect(cartTotalCents(lines, context)).toBe(935000);
    expect(cartToLines(lines, context)).toEqual([
      { productId: "cable", condition: "good", qty: 1, unitIds: [], unitPriceCents: 35000 },
      { productId: "laptop", condition: "good", qty: 1, unitIds: ["u1"], unitPriceCents: 900000 },
    ]);
    expect(belowReference({ ...lines[0], price: "200" })).toBe(true);
    expect(cartToLines([{ ...lines[0], qty: "9" }], context)).toBeNull();
  });

  it("la ganancia sale en vivo contra lo que costó; avisa si falta algún costo", () => {
    let lines = addScanned([], context, "750100").lines;
    lines = addScanned(lines, context, "750100").lines;
    expect(cartLineProfit(lines[0], 2)).toBe(14000);
    expect(cartProfit(lines, context)).toEqual({ cents: 14000, complete: true });
    lines = lines.map((line) => ({ ...line, price: "250" }));
    expect(cartProfit(lines, context)).toEqual({ cents: -6000, complete: true });
    lines = addScanned(lines, context, "5CD1").lines;
    expect(cartProfit(lines, context)?.complete).toBe(false);
    expect(cartProfit([], context)).toBeNull();
  });
});

describe("tres precios (Fase 27)", () => {
  // Público 350, preferente 300, mayoreo 250 desde 3 piezas.
  const tiered: SellContext = {
    ...context,
    stock: [{ ...stock[0]!, qty: 10 }],
    price: (_productId, _condition, options = {}) => {
      if ((options.qty ?? 1) >= 3)
        return { suggestedCents: 25000, refCents: 25000, tier: "wholesale" };
      if (options.preferred) return { suggestedCents: 30000, refCents: 25000, tier: "preferred" };
      return { suggestedCents: 35000, refCents: 25000, tier: "base" };
    },
  };

  it("al llegar a las piezas del mayoreo, el precio que nadie tocó baja solo", () => {
    const { lines } = addProduct([], tiered, "cable");
    expect(lines[0]?.price).toBe("350.00");
    const three = repriceLines([{ ...lines[0]!, qty: "3" }], tiered, false);
    expect(three[0]).toMatchObject({ price: "250.00", tier: "wholesale" });
    // De regreso a 1 pieza vuelve al de siempre.
    expect(repriceLines([{ ...three[0]!, qty: "1" }], tiered, false)[0]?.price).toBe("350.00");
  });

  it("al elegir un cliente preferente se pone su precio", () => {
    const { lines } = addProduct([], tiered, "cable");
    expect(repriceLines(lines, tiered, true)[0]).toMatchObject({
      price: "300.00",
      tier: "preferred",
    });
  });

  it("un precio escrito a mano no se toca", () => {
    const { lines } = addProduct([], tiered, "cable");
    const manual = [{ ...lines[0]!, price: "320.00", qty: "5" }];
    expect(repriceLines(manual, tiered, true)).toBe(manual);
  });
});

describe("escoger la calidad en el renglón", () => {
  it("el código agrega la mejor calidad y se puede cambiar a otra que haya", () => {
    expect(sellableConditions(context, "cable")).toEqual(["good", "detail"]);
    const { lines } = addProduct([], context, "cable");
    expect(lines[0]?.condition).toBe("good");
    const moved = changeLineCondition(lines, context, lines[0]!.key, "detail");
    expect(moved).toHaveLength(1);
    expect(moved[0]).toMatchObject({ condition: "detail", key: "cable|detail", qty: "1" });
  });

  it("las piezas no pasan de lo que hay en la nueva calidad", () => {
    const { lines } = addProduct([], context, "cable");
    const two = [{ ...lines[0]!, qty: "2" }];
    expect(changeLineCondition(two, context, two[0]!.key, "detail")[0]?.qty).toBe("1");
  });

  it("si ya había un renglón de esa calidad, se suman", () => {
    let lines = addProduct([], context, "cable").lines;
    lines = addProduct(lines, context, "cable").lines;
    lines = addProduct(lines, context, "cable").lines;
    expect(lines.map((line) => line.condition)).toEqual(["good", "detail"]);
    const merged = changeLineCondition(lines, context, "cable|good", "detail");
    expect(merged).toEqual([expect.objectContaining({ key: "cable|detail", qty: "3" })]);
  });

  it("un precio escrito a mano se queda al cambiar de calidad", () => {
    const { lines } = addProduct([], context, "cable");
    const manual = [{ ...lines[0]!, price: "100.00" }];
    expect(changeLineCondition(manual, context, manual[0]!.key, "detail")[0]?.price).toBe("100.00");
  });
});
