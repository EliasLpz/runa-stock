import { describe, expect, it } from "vitest";
import { parseQty, selectionToTarget } from "./target";

describe("selección de piezas", () => {
  it("convierte unidades y cantidades al cuerpo de la ruta", () => {
    expect(
      selectionToTarget(
        {
          kind: "quantity",
          productId: "cable",
          productName: "Cable",
          condition: "good",
          locationId: "main",
          available: 5,
        },
        2,
      ),
    ).toEqual({
      kind: "quantity",
      productId: "cable",
      condition: "good",
      locationId: "main",
      qty: 2,
    });
    expect(
      selectionToTarget(
        { kind: "units", productName: "Laptop", units: [{ id: "u1" } as never] },
        1,
      ),
    ).toEqual({ kind: "units", unitIds: ["u1"] });
  });

  it("valida la cantidad contra lo disponible", () => {
    expect(parseQty("3", 5)).toBe(3);
    expect(parseQty("6", 5)).toBeNull();
    expect(parseQty("0", 5)).toBeNull();
    expect(parseQty("1.5", 5)).toBeNull();
    expect(parseQty("", 5)).toBeNull();
  });
});
