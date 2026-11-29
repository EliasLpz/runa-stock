import { describe, expect, it } from "vitest";
import { ledgerAging } from "./schema";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 200 * DAY;

describe("antigüedad del saldo", () => {
  it("los pagos saldan los cargos más viejos primero", () => {
    const aging = ledgerAging(
      [
        { type: "charge", amountCents: 10000, at: NOW - 100 * DAY },
        { type: "charge", amountCents: 5000, at: NOW - 40 * DAY },
        { type: "charge", amountCents: 3000, at: NOW - 5 * DAY },
        { type: "payment", amountCents: 12000, at: NOW - 2 * DAY },
      ],
      NOW,
    );
    expect(aging.balanceCents).toBe(6000);
    expect(aging.oldestUnpaidAt).toBe(NOW - 40 * DAY);
    expect(aging.buckets).toEqual([3000, 3000, 0, 0]);
  });

  it("ajustes negativos abonan; un saldo a favor queda sin antigüedad", () => {
    const aging = ledgerAging(
      [
        { type: "charge", amountCents: 1000, at: NOW - 95 * DAY },
        { type: "adjustment", amountCents: -1500, at: NOW - 3 * DAY },
        { type: "charge", amountCents: 200, at: NOW - 1 * DAY },
      ],
      NOW,
    );
    expect(aging.balanceCents).toBe(-300);
    expect(aging.oldestUnpaidAt).toBeNull();
    expect(aging.buckets).toEqual([0, 0, 0, 0]);
  });

  it("prepago: cargo y pago juntos no deben nada", () => {
    const aging = ledgerAging(
      [
        { type: "charge", amountCents: 5600, at: NOW - DAY },
        { type: "payment", amountCents: 5600, at: NOW - DAY },
      ],
      NOW,
    );
    expect(aging).toEqual({ balanceCents: 0, oldestUnpaidAt: null, buckets: [0, 0, 0, 0] });
  });
});
