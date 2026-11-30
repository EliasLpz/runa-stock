import { describe, expect, it } from "vitest";
import {
  approvalShortages,
  belowReference,
  editorTotals,
  editorShortages,
  editorToLines,
  type EditorLine,
} from "./editor";

const cable: EditorLine = {
  key: "a",
  kind: "product",
  productId: "cable",
  name: "Cable",
  condition: "good",
  qty: "3",
  price: "150",
  refPriceCents: 16000,
};
const install: EditorLine = {
  key: "b",
  kind: "free",
  description: "Instalación",
  qty: "1",
  price: "200.50",
};

describe("editor de cotización", () => {
  it("convierte a centavos y suma con descuento", () => {
    expect(editorToLines([cable, install])).toEqual([
      { kind: "product", productId: "cable", condition: "good", qty: 3, unitPriceCents: 15000 },
      { kind: "free", description: "Instalación", qty: 1, unitPriceCents: 20050 },
    ]);
    expect(editorTotals([cable, install], 1000)).toEqual({
      subtotalCents: 65050,
      discountCents: 1000,
      totalCents: 64050,
    });
    expect(editorTotals([cable], 999_999).totalCents).toBe(0);
  });

  it("rechaza incompletas y repetidas; avisa bajo la referencia", () => {
    expect(editorToLines([{ ...cable, qty: "0" }])).toBeNull();
    expect(editorToLines([{ ...install, description: " " }])).toBeNull();
    expect(editorToLines([cable, { ...cable, key: "c" }])).toBeNull();
    expect(editorToLines([cable, { ...cable, key: "c", condition: "detail" }])).not.toBeNull();
    expect(belowReference(cable)).toBe(true);
    expect(belowReference({ ...cable, price: "160" })).toBe(false);
  });

  it("calcula lo que falta para aprobar, sin contar series ni conceptos libres", () => {
    const lines = [
      {
        lineId: "l1",
        kind: "product" as const,
        productId: "cable",
        description: "Cable",
        condition: "good" as const,
        serialized: false,
        qty: 7,
        unitPriceCents: 1,
      },
      {
        lineId: "l2",
        kind: "product" as const,
        productId: "laptop",
        description: "Laptop",
        condition: "good" as const,
        serialized: true,
        qty: 2,
        unitPriceCents: 1,
      },
      {
        lineId: "l3",
        kind: "free" as const,
        productId: null,
        description: "Flete",
        condition: null,
        serialized: false,
        qty: 1,
        unitPriceCents: 1,
      },
    ];
    expect(approvalShortages({ lines }, () => 5)).toEqual([
      { lineId: "l1", description: "Cable", missing: 2 },
    ]);
    expect(approvalShortages({ lines }, () => -1)[0].missing).toBe(7);
  });

  it("avisa lo que no alcanza al cotizar, por producto y condición", () => {
    const stock: Record<string, number> = { "cable|good": 2, "cable|detail": 9 };
    const available = (productId: string, condition: string) =>
      stock[`${productId}|${condition}`] ?? 0;
    expect(editorShortages([cable, install], available)).toEqual([
      {
        productId: "cable",
        condition: "good",
        name: "Cable",
        required: 3,
        available: 2,
        missing: 1,
      },
    ]);
    expect(editorShortages([{ ...cable, condition: "detail" }], available)).toEqual([]);
    // Sin existencias (o en negativo) falta todo; una cantidad inválida no cuenta todavía.
    expect(editorShortages([{ ...cable, productId: "nada" }], () => -4)[0]).toMatchObject({
      available: 0,
      missing: 3,
    });
    expect(editorShortages([{ ...cable, qty: "" }], () => 0)).toEqual([]);
  });
});
