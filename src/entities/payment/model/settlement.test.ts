import { describe, expect, it } from "vitest";
import {
  amountToCents,
  parseReleaseReport,
  settlementRowId,
  settlementTotals,
  type PaymentSettlement,
} from "./settlement";

const CSV = [
  "DATE;SOURCE_ID;EXTERNAL_REFERENCE;ORDER_MP;RECORD_TYPE;DESCRIPTION;GROSS_AMOUNT;MP_FEE_AMOUNT;FINANCING_FEE_AMOUNT;TAXES_AMOUNT;NET_CREDIT_AMOUNT;NET_DEBIT_AMOUNT;PAYMENT_METHOD_TYPE",
  "2026-12-01T00:00:00.000-06:00;;;;initial_available_balance;;;;;;1000.00;0;",
  "2026-12-02T10:00:00.000-06:00;123456;charly_0123456789abcdef01234567;ORD01;release;payment;500.00;-19.95;-0;-2.50;477.55;0;credit_card",
  '2026-12-03T10:00:00.000-06:00;123457;"otra;cosa";;release;refund;-100.00;0;0;0;0;100.00;credit_card',
  "2026-12-04T10:00:00.000-06:00;;;;available_balance;pre_payout_1;;;;;;;",
].join("\n");

describe("reporte de liberaciones (Fase 22)", () => {
  it("se queda con los renglones liberados, en centavos y con comisión positiva", () => {
    const rows = parseReleaseReport(CSV);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      sourceId: "123456",
      externalReference: "charly_0123456789abcdef01234567",
      orderMp: "ORD01",
      description: "payment",
      grossCents: 50_000,
      feeCents: 1_995,
      taxesCents: 250,
      netCents: 47_755,
      paymentMethodType: "credit_card",
    });
    expect(rows[1]).toMatchObject({
      externalReference: "otra;cosa",
      description: "refund",
      netCents: -10_000,
    });
  });

  it("separador con coma, encabezados en minúsculas y montos raros", () => {
    const rows = parseReleaseReport(
      "﻿date,source_id,description,net_credit_amount\n2026-12-02T10:00:00Z,9,payment,10.5\n",
    );
    expect(rows).toEqual([expect.objectContaining({ sourceId: "9", netCents: 1_050 })]);
    expect(amountToCents("1,234.56")).toBe(123_456);
    expect(amountToCents("12,30")).toBe(1_230);
    expect(amountToCents("")).toBe(0);
    expect(parseReleaseReport("")).toEqual([]);
  });

  it("id estable y totales con lo que no es de Runa aparte", () => {
    expect(settlementRowId({ sourceId: "12/3", description: "payment", date: 5 })).toBe(
      "12-3_payment_5",
    );
    const base = {
      id: "x",
      locationId: "main",
      intentId: null,
      target: null,
      folio: null,
      description: "payment",
      sourceId: "1",
      releasedAt: 1,
      paymentMethodType: null,
    };
    const rows: PaymentSettlement[] = [
      { ...base, matched: true, grossCents: 500, feeCents: 20, taxesCents: 5, netCents: 475 },
      { ...base, matched: false, grossCents: 100, feeCents: 4, taxesCents: 0, netCents: 96 },
    ];
    expect(settlementTotals(rows)).toEqual({
      grossCents: 500,
      feeCents: 20,
      taxesCents: 5,
      netCents: 475,
      otherNetCents: 96,
      count: 1,
    });
  });
});
