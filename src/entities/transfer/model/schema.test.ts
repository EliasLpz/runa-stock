import { describe, expect, it } from "vitest";
import {
  formatTransferFolio,
  lineOutstanding,
  suggestBranchPrice,
  transferInputSchema,
  transferTotalCents,
} from "./schema";

describe("asignaciones", () => {
  it("folio, total y pendientes", () => {
    expect(formatTransferFolio(7)).toBe("AS-0007");
    expect(
      transferTotalCents([
        { qty: 3, branchPriceCents: 28000 },
        { qty: 1, branchPriceCents: 33000 },
      ]),
    ).toBe(117000);
    expect(lineOutstanding({ qty: 5, returnedQty: 2 })).toBe(3);
  });

  it("sugiere el último precio, luego la base con descuento, luego la base", () => {
    const base = {
      lastPriceCents: null,
      directPriceCents: null,
      discountPct: null,
      markupPct: null,
      publicPriceCents: null,
    };
    expect(suggestBranchPrice({ ...base, lastPriceCents: 28000, directPriceCents: 1 })).toBe(28000);
    expect(suggestBranchPrice({ ...base, directPriceCents: 25000, markupPct: 12 })).toBe(28000);
    expect(suggestBranchPrice({ ...base, directPriceCents: 25000, discountPct: 20 })).toBe(20000);
    expect(suggestBranchPrice({ ...base, publicPriceCents: 40000, discountPct: 10 })).toBe(36000);
    expect(suggestBranchPrice({ ...base, directPriceCents: 25000 })).toBe(25000);
    expect(suggestBranchPrice({ ...base, publicPriceCents: 40000 })).toBe(40000);
    expect(suggestBranchPrice(base)).toBeNull();
  });

  it("no asigna lo que está en reparación", () => {
    const line = { productId: "p", condition: "in_repair", qty: 1, branchPriceCents: 1 };
    expect(
      transferInputSchema.safeParse({ toLocationId: "tia", paymentMode: "credit", lines: [line] })
        .success,
    ).toBe(false);
    expect(
      transferInputSchema.safeParse({
        toLocationId: "tia",
        paymentMode: "credit",
        lines: [{ ...line, condition: "scrap" }],
      }).success,
    ).toBe(true);
  });
});
