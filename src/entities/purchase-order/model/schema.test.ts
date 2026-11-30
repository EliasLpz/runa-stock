import { describe, expect, it } from "vitest";
import {
  formatFolio,
  lineCostCents,
  paidDifferenceCents,
  purchaseOrderInputSchema,
} from "./schema";

describe("orden de compra", () => {
  it("costo por línea y diferencia contra lo pagado", () => {
    expect(lineCostCents({ kind: "item", qty: 10, unitCostCents: 200000 })).toBe(2000000);
    expect(lineCostCents({ kind: "bundle", bundleTotalCents: 300000 })).toBe(300000);
    expect(
      paidDifferenceCents({
        totalPaidCents: 2300000,
        lines: [
          { kind: "item", qty: 10, unitCostCents: 200000 },
          { kind: "bundle", bundleTotalCents: 300000 },
        ],
      }),
    ).toBe(0);
  });

  it("una orden mezcla líneas item y bundle", () => {
    const parsed = purchaseOrderInputSchema.safeParse({
      supplierId: "steren",
      purchasedAt: 1,
      totalPaidCents: 750000,
      lines: [
        { kind: "bundle", label: "Caja de garantías", bundleTotalCents: 300000 },
        { kind: "item", productId: "laptop", qty: 1, unitCostCents: 450000 },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it("folio con ceros a la izquierda", () => {
    expect(formatFolio(7)).toBe("OC-0007");
  });
});
