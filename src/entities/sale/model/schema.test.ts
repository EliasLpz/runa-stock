import { describe, expect, it } from "vitest";
import {
  changeCents,
  formatSaleFolio,
  saleBalanceCents,
  saleInputSchema,
  saleTotalCents,
  whatsAppNumber,
} from "./schema";

describe("ventas", () => {
  it("folio, total, saldo y cambio", () => {
    expect(formatSaleFolio(12)).toBe("V-0012");
    expect(
      saleTotalCents([
        { qty: 2, unitPriceCents: 35000 },
        { qty: 1, unitPriceCents: 9900 },
      ]),
    ).toBe(79900);
    expect(saleBalanceCents({ totalCents: 10000, paidCents: 4000 })).toBe(6000);
    expect(saleBalanceCents({ totalCents: 10000, paidCents: 12000 })).toBe(0);
    expect(changeCents(35000, 50000)).toBe(15000);
    expect(changeCents(35000, 20000)).toBeNull();
  });

  it("número de WhatsApp", () => {
    expect(whatsAppNumber("55 1234 5678")).toBe("525512345678");
    expect(whatsAppNumber("+52 1 55 1234 5678")).toBe("5215512345678");
    expect(whatsAppNumber("123")).toBeNull();
    expect(whatsAppNumber(null)).toBeNull();
  });

  it("no vende lo que está en reparación ni precios negativos", () => {
    const base = {
      locationId: "main",
      origin: "quick",
      lines: [{ productId: "p1", condition: "good", qty: 1, unitPriceCents: 100 }],
      paidCents: 100,
      method: "cash",
    };
    expect(saleInputSchema.safeParse(base).success).toBe(true);
    expect(
      saleInputSchema.safeParse({
        ...base,
        lines: [{ ...base.lines[0], condition: "in_repair" }],
      }).success,
    ).toBe(false);
    expect(
      saleInputSchema.safeParse({ ...base, lines: [{ ...base.lines[0], unitPriceCents: -1 }] })
        .success,
    ).toBe(false);
  });
});
