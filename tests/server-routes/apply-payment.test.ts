// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { applyPayment } from "@/entities/payment/server";
import type { NormalizedPayment } from "@/entities/payment";
import { FakeAdminFirestore } from "./fake-admin";

/**
 * Fase 18 · `applyPayment` (D-18.2, D-18.4, D-P12): el único que toca ventas y tickets con un
 * pago en línea. Valida referencia, cobrador y monto; es idempotente por la bitácora.
 */
const WID = "charly";
const LOC = "norte";
const INTENT = "intent1";

let db: FakeAdminFirestore;

const payment = (overrides: Partial<NormalizedPayment> = {}): NormalizedPayment => ({
  externalPaymentId: "777",
  externalReference: `${WID}:${INTENT}`,
  collectorId: "seller-1",
  amountCents: 30_000,
  refundedCents: 0,
  status: "approved",
  method: "credit_card",
  approvedAt: 1_000,
  ...overrides,
});

function apply(p: NormalizedPayment, provider: "mercadopago" | "fake" = "mercadopago") {
  return applyPayment(db as never, { workspaceId: WID, provider, payment: p });
}

function seedIntent(target: { kind: string; id: string }, amountCents = 30_000) {
  db.seed(`paymentIntents/${WID}__${INTENT}`, {
    workspaceId: WID,
    provider: "mercadopago",
    locationId: LOC,
    target,
    amountCents,
    currency: "MXN",
    expiresAt: 9_999_999_999_999,
    status: "open",
    payments: {},
    createdAt: 1,
  });
}

const sale = () => db.raw(`workspaces/${WID}/sales/v1`)!;

beforeEach(() => {
  db = new FakeAdminFirestore();
  db.seed(`workspaces/${WID}`, { status: "active", ownerId: WID });
  db.seed(`workspaces/${WID}/paymentAccounts/${LOC}`, {
    provider: "mercadopago",
    externalUserId: "seller-1",
    status: "active",
  });
  db.seed(`workspaces/${WID}/sales/v1`, {
    locationId: LOC,
    status: "completed",
    origin: "ticket",
    originId: "t1",
    totalCents: 50_000,
    paidCents: 20_000,
    payments: [{ at: 1, amountCents: 20_000, method: "cash", byName: "Ana", reference: null }],
  });
  db.seed(`workspaces/${WID}/tickets/t1`, { locationId: LOC, status: "in_progress", saleId: "v1" });
  seedIntent({ kind: "sale", id: "v1" });
});

describe("applyPayment · abono", () => {
  it("abona el saldo como 'online' con la referencia del pago y marca el ticket pagado", async () => {
    const result = await apply(payment());
    expect(result).toMatchObject({ outcome: "applied", creditCents: 30_000, alert: null });
    expect(sale().paidCents).toBe(50_000);
    expect((sale().payments as unknown[]).at(-1)).toMatchObject({
      amountCents: 30_000,
      method: "online",
      byName: "Mercado Pago",
      reference: "777",
    });
    expect(db.raw(`workspaces/${WID}/tickets/t1`)?.payment).toMatchObject({
      status: "paid",
      intentId: INTENT,
    });
    expect(db.raw(`paymentIntents/${WID}__${INTENT}`)?.status).toBe("approved");
    expect(db.raw(`workspaces/${WID}/paymentEvents/mercadopago_777_approved_0`)).toMatchObject({
      outcome: "applied",
    });
  });

  it("el mismo aviso dos veces no duplica el abono", async () => {
    await apply(payment());
    expect(await apply(payment())).toEqual({ outcome: "duplicate" });
    expect(sale().paidCents).toBe(50_000);
    expect(sale().payments as unknown[]).toHaveLength(2);
  });

  it("dos pagos distintos al mismo enlace: registra los dos y avisa 'pagado de más'", async () => {
    await apply(payment());
    const second = await apply(payment({ externalPaymentId: "778" }));
    expect(second).toMatchObject({ outcome: "applied", alert: "overpaid" });
    expect(sale().paidCents).toBe(80_000);
    expect(sale().paymentAlert).toMatchObject({ kind: "overpaid", reference: "778" });
  });

  it("pagar una venta ya cancelada se registra y avisa (avisa y no bloquea)", async () => {
    db.seed(`workspaces/${WID}/sales/v1`, { ...sale(), status: "cancelled" });
    expect(await apply(payment())).toMatchObject({ alert: "paid_while_closed" });
    expect(sale().paidCents).toBe(50_000);
  });
});

describe("applyPayment · validación (no confía en el aviso)", () => {
  it("referencia de otra bodega, cobrador distinto o monto distinto: no cambia nada", async () => {
    const cases: Array<[Partial<NormalizedPayment>, string]> = [
      [{ externalReference: `otra:${INTENT}` }, "workspace"],
      [{ externalReference: "basura" }, "reference"],
      [{ collectorId: "otro-vendedor" }, "collector"],
      [{ amountCents: 29_999 }, "amount"],
      [{ externalReference: `${WID}:noexiste` }, "intent_missing"],
    ];
    for (const [overrides, reason] of cases) {
      expect(await apply(payment(overrides))).toEqual({ outcome: "ignored", reason });
    }
    expect(sale().paidCents).toBe(20_000);
    expect(db.list(`workspaces/${WID}/paymentEvents`)).toHaveLength(0);
  });

  it("un intento de otro proveedor no se aplica con este", async () => {
    expect(await apply(payment(), "fake")).toEqual({ outcome: "ignored", reason: "provider" });
  });

  it("cuenta desconectada después del pago: el cobrador guardado sigue validando", async () => {
    db.seed(`workspaces/${WID}/paymentAccounts/${LOC}`, {
      externalUserId: "seller-1",
      status: "disconnected",
    });
    expect(await apply(payment())).toMatchObject({ outcome: "applied" });
  });
});

describe("applyPayment · reembolsos y contracargos (D-P12)", () => {
  it("reembolso parcial y luego total: abonos negativos, sin cancelar la venta", async () => {
    await apply(payment());
    const partial = await apply(payment({ refundedCents: 10_000 }));
    expect(partial).toMatchObject({ outcome: "applied", debitCents: 10_000, alert: "refunded" });
    expect(sale().paidCents).toBe(40_000);
    expect(db.raw(`workspaces/${WID}/tickets/t1`)?.payment).toMatchObject({ status: "partial" });

    await apply(payment({ status: "refunded", refundedCents: 30_000 }));
    expect(sale().paidCents).toBe(20_000);
    expect(sale().status).toBe("completed");
    expect((sale().payments as Array<{ amountCents: number }>).map((p) => p.amountCents)).toEqual([
      20_000, 30_000, -10_000, -20_000,
    ]);
    expect(db.raw(`paymentIntents/${WID}__${INTENT}`)?.status).toBe("refunded");
  });

  it("contracargo: devuelve y avisa", async () => {
    await apply(payment());
    expect(await apply(payment({ status: "charged_back" }))).toMatchObject({
      debitCents: 30_000,
      alert: "charged_back",
    });
    expect(sale().paymentAlert).toMatchObject({ kind: "charged_back" });
  });

  it("pendiente y rechazado sólo quedan en la bitácora", async () => {
    expect(await apply(payment({ status: "pending" }))).toEqual({ outcome: "recorded" });
    expect(await apply(payment({ status: "rejected" }))).toEqual({ outcome: "recorded" });
    expect(sale().paidCents).toBe(20_000);
    expect(db.raw(`paymentIntents/${WID}__${INTENT}`)?.status).toBe("open");
  });
});

describe("applyPayment · cotizaciones", () => {
  it("emitida: el pago es anticipo en la cotización", async () => {
    db.seed(`workspaces/${WID}/quotations/c1`, {
      locationId: LOC,
      status: "sent",
      totalCents: 60_000,
      paidCents: 0,
      payments: [],
      saleId: null,
      ticketId: null,
    });
    seedIntent({ kind: "quotation", id: "c1" });
    await apply(payment());
    expect(db.raw(`workspaces/${WID}/quotations/c1`)).toMatchObject({ paidCents: 30_000 });
  });

  it("aprobada: va a su venta y se refleja en la cotización", async () => {
    db.seed(`workspaces/${WID}/quotations/c1`, {
      locationId: LOC,
      status: "approved",
      totalCents: 50_000,
      paidCents: 20_000,
      payments: [],
      saleId: "v1",
      ticketId: "t1",
    });
    db.seed(`workspaces/${WID}/sales/v1`, { ...sale(), origin: "quotation", originId: "c1" });
    seedIntent({ kind: "quotation", id: "c1" });
    await apply(payment());
    expect(sale().paidCents).toBe(50_000);
    expect(db.raw(`workspaces/${WID}/quotations/c1`)?.paidCents).toBe(50_000);
    expect(db.raw(`workspaces/${WID}/tickets/t1`)?.payment).toMatchObject({ status: "paid" });
  });
});
