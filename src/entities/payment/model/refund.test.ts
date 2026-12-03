import { describe, expect, it } from "vitest";
import { refundablePayments } from "./refund";

const pay = (amountCents: number, extra: Record<string, unknown> = {}) => ({
  at: 1,
  amountCents,
  method: "online" as const,
  byName: "Mercado Pago",
  reference: "ORD1",
  ...extra,
});

describe("refundablePayments (Fase 22)", () => {
  it("agrupa por orden y resta lo reembolsado", () => {
    expect(
      refundablePayments([
        pay(30_000),
        pay(-5_000),
        pay(20_000, { reference: "ORD2", method: "card", byName: "Mercado Pago Point" }),
      ]),
    ).toEqual([
      expect.objectContaining({ reference: "ORD1", remainingCents: 25_000, refundedCents: 5_000 }),
      expect.objectContaining({ reference: "ORD2", remainingCents: 20_000, method: "card" }),
    ]);
  });

  it("deja fuera los abonos a mano y lo ya devuelto completo", () => {
    expect(
      refundablePayments([
        pay(10_000, { method: "card", byName: "Charly", reference: "123" }),
        pay(10_000, { method: "cash", byName: "Mercado Pago" }),
        pay(10_000, { reference: "ORD3" }),
        pay(-10_000, { reference: "ORD3" }),
        pay(10_000, { reference: null }),
      ]),
    ).toEqual([]);
  });
});
