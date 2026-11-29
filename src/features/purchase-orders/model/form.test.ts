import { describe, expect, it } from "vitest";
import { dateInputToMs, formToInput, msToDateInput, purchaseOrderFormSchema } from "./form";

describe("formulario de orden de compra", () => {
  it("convierte pesos a centavos y fechas al mediodía local", () => {
    const values = {
      supplierId: "",
      purchasedOn: "2026-11-28",
      totalPaid: "7,500",
      notes: " ",
      lines: [
        { kind: "bundle" as const, label: "Caja Steren", total: "3000" },
        { kind: "item" as const, productId: "laptop", label: "", qty: "1", unitCost: "4500.00" },
      ],
    };
    expect(purchaseOrderFormSchema.safeParse(values).success).toBe(true);
    const input = formToInput(values, []);
    expect(input.totalPaidCents).toBe(750000);
    expect(input.supplierId).toBeNull();
    expect(input.lines).toEqual([
      { lineId: undefined, kind: "bundle", label: "Caja Steren", bundleTotalCents: 300000 },
      {
        lineId: undefined,
        kind: "item",
        productId: "laptop",
        label: "",
        qty: 1,
        unitCostCents: 450000,
      },
    ]);
    expect(msToDateInput(dateInputToMs("2026-11-28"))).toBe("2026-11-28");
  });

  it("rechaza montos inválidos y órdenes sin líneas", () => {
    const base = { supplierId: "", purchasedOn: "2026-11-28", notes: "", lines: [] };
    expect(purchaseOrderFormSchema.safeParse({ ...base, totalPaid: "100" }).success).toBe(false);
    expect(
      purchaseOrderFormSchema.safeParse({
        ...base,
        totalPaid: "1.234",
        lines: [{ kind: "bundle", label: "x", total: "1" }],
      }).success,
    ).toBe(false);
  });
});
