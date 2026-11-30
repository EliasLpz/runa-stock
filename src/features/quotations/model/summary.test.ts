import { describe, expect, it } from "vitest";
import { includedTaxCents } from "@/entities/pdf-settings/model/schema";
import {
  discountFromPct,
  discountLabel,
  legacyDiscountPct,
} from "@/entities/quotation/model/schema";
import { priceSummary } from "./summary";

describe("Ajustes 8 · resumen de la cotización", () => {
  it("el IVA va incluido: se desglosa, no se suma", () => {
    // $1,160 con 16% incluido: $1,000 de base y $160 de IVA.
    expect(includedTaxCents(116000, 16)).toBe(16000);
    expect(includedTaxCents(100, 16)).toBe(14);
    expect(includedTaxCents(116000, 0)).toBe(0);
  });

  it("el descuento es un porcentaje del subtotal y no pasa de él", () => {
    expect(discountFromPct(1025000, 5)).toBe(51250);
    expect(discountFromPct(333, 10)).toBe(33);
    expect(discountFromPct(1000, 100)).toBe(1000);
    expect(discountFromPct(1000, 0)).toBe(0);
  });

  it("un borrador de antes, en pesos, se abre con su porcentaje", () => {
    expect(
      legacyDiscountPct({ discountPct: null, discountCents: 5000, subtotalCents: 100000 }),
    ).toBe(5);
    expect(legacyDiscountPct({ discountPct: 12.5, discountCents: 0, subtotalCents: 0 })).toBe(12.5);
    expect(discountLabel({ discountPct: 10, discountReason: "Familia" })).toBe(
      "Descuento 10% (Familia)",
    );
  });

  it("ganancia contra el costo, y avisa si es parcial", () => {
    const summary = priceSummary({
      subtotalCents: 120000,
      discountCents: 4000,
      discountLabel: "Descuento",
      totalCents: 116000,
      taxPct: 16,
      cost: { cents: 70000, complete: false },
      paidCents: 16000,
    });
    expect(summary.rows.map((row) => row.cents)).toEqual([120000, -4000]);
    const after = Object.fromEntries(summary.after.map((row) => [row.label, row]));
    expect(after["IVA incluido (16%)"]?.cents).toBe(16000);
    expect(after["Ganancia"]?.cents).toBe(46000);
    expect(after["Ganancia"]?.hint).toContain("parcial");
    expect(after["Saldo"]?.cents).toBe(100000);
  });
});
