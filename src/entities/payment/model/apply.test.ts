import { describe, expect, it } from "vitest";
import { nextIntentStatus, paymentAlert, paymentEffect, ticketPaymentStatus } from "./apply";
import { externalReference, parseExternalReference, paymentEventId } from "./intent";
import type { NormalizedPayment } from "./provider";

const base: NormalizedPayment = {
  externalPaymentId: "123",
  externalReference: "wid:intent",
  collectorId: "c1",
  amountCents: 50_000,
  refundedCents: 0,
  status: "approved",
  method: "credit_card",
  approvedAt: 10,
};

describe("paymentEffect (D-18.2)", () => {
  it("el primer approved abona el monto; el mismo otra vez ya no", () => {
    const first = paymentEffect(undefined, base, 1);
    expect(first).toMatchObject({ creditCents: 50_000, debitCents: 0 });
    expect(first.record).toMatchObject({ credited: true, refundedCents: 0, at: 10 });
    expect(paymentEffect(first.record, base, 2)).toMatchObject({ creditCents: 0, debitCents: 0 });
  });

  it("reembolso parcial (sigue approved) y luego total: devuelve sólo la diferencia (D-P12)", () => {
    const paid = paymentEffect(undefined, base, 1).record;
    const partial = paymentEffect(paid, { ...base, refundedCents: 20_000 }, 2);
    expect(partial).toMatchObject({ creditCents: 0, debitCents: 20_000 });
    const full = paymentEffect(partial.record, { ...base, status: "refunded" }, 3);
    expect(full).toMatchObject({ creditCents: 0, debitCents: 30_000 });
    expect(full.record.refundedCents).toBe(50_000);
  });

  it("un reembolso que llega antes que el approved abona y devuelve, para que cuadre", () => {
    const effect = paymentEffect(undefined, { ...base, status: "refunded" }, 1);
    expect(effect).toMatchObject({ creditCents: 50_000, debitCents: 50_000 });
  });

  it("contracargo devuelve todo lo que falte", () => {
    const paid = paymentEffect(undefined, base, 1).record;
    expect(paymentEffect(paid, { ...base, status: "charged_back" }, 2)).toMatchObject({
      debitCents: 50_000,
    });
  });

  it("pending, rejected y cancelled no mueven dinero", () => {
    for (const status of ["pending", "rejected", "cancelled"] as const) {
      expect(paymentEffect(undefined, { ...base, status }, 1)).toMatchObject({
        creditCents: 0,
        debitCents: 0,
      });
    }
  });
});

describe("estado del intento y avisos", () => {
  it("approved, reembolsado, contracargo; un rechazo deja reintentar; OXXO vencido expira", () => {
    const credit = paymentEffect(undefined, base, 1);
    expect(nextIntentStatus({ status: "open" }, base, credit)).toBe("approved");
    const rejected = { ...base, status: "rejected" as const };
    expect(
      nextIntentStatus({ status: "open" }, rejected, paymentEffect(undefined, rejected, 1)),
    ).toBe("open");
    const cancelled = { ...base, status: "cancelled" as const };
    expect(
      nextIntentStatus({ status: "open" }, cancelled, paymentEffect(undefined, cancelled, 1)),
    ).toBe("expired");
  });

  it("pagado de más, pagado a algo cerrado, reembolso", () => {
    const credit = paymentEffect(undefined, base, 1);
    const args = { effect: credit, payment: base, targetOpen: true, totalCents: 50_000 };
    expect(paymentAlert({ ...args, paidCents: 50_000 })).toBeNull();
    expect(paymentAlert({ ...args, paidCents: 100_000 })).toBe("overpaid");
    expect(paymentAlert({ ...args, targetOpen: false, paidCents: 50_000 })).toBe(
      "paid_while_closed",
    );
    const refund = paymentEffect(credit.record, { ...base, status: "refunded" }, 2);
    expect(paymentAlert({ ...args, effect: refund, paidCents: 0 })).toBe("refunded");
  });

  it("estado de cobro del ticket", () => {
    expect(ticketPaymentStatus(50_000, 50_000)).toBe("paid");
    expect(ticketPaymentStatus(10_000, 50_000)).toBe("partial");
    expect(ticketPaymentStatus(0, 50_000)).toBe("refunded");
  });
});

describe("referencias", () => {
  it("{wid}_{intento} de ida y vuelta, sin `:` (Mercado Pago lo rechaza) y nada raro pasa", () => {
    const intent = "0123456789abcdef01234567";
    const reference = externalReference("seed-demo_x", intent);
    expect(reference).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    expect(parseExternalReference(reference)).toEqual({
      workspaceId: "seed-demo_x",
      intentId: intent,
    });
    expect(
      parseExternalReference(externalReference("D0MUN7h7O1U5aT8THdLi0JWU5lT2", intent)),
    ).toEqual({ workspaceId: "D0MUN7h7O1U5aT8THdLi0JWU5lT2", intentId: intent });
    expect(parseExternalReference("wid1/abc")).toBeNull();
    expect(parseExternalReference("wid1_abc")).toBeNull();
    expect(parseExternalReference("a:b:c")).toBeNull();
  });

  it("sigue leyendo el formato viejo {wid}:{intentId}", () => {
    expect(parseExternalReference("wid1:abc-_1")).toEqual({
      workspaceId: "wid1",
      intentId: "abc-_1",
    });
  });

  it("la bitácora distingue estado y reembolsado, y limpia el id", () => {
    expect(paymentEventId("mercadopago", base)).toBe("mercadopago_123_approved_0");
    expect(paymentEventId("mercadopago", { ...base, refundedCents: 100 })).toBe(
      "mercadopago_123_approved_100",
    );
    expect(paymentEventId("fake", { ...base, externalPaymentId: "a/b.c" })).toBe(
      "fake_a-b-c_approved_0",
    );
  });
});
