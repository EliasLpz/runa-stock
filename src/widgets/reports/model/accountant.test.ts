import { describe, expect, it } from "vitest";
import type { PaymentSettlement } from "@/entities/payment";
import type { Sale, SalePayment } from "@/entities/sale";
import {
  accountantPaymentRows,
  accountantSalesRows,
  accountantTotals,
  csvPesos,
  depositFor,
  recentMonths,
} from "./accountant";

const DEC = { from: new Date(2026, 11, 1).getTime(), to: new Date(2027, 0, 1).getTime() };
const at = (day: number, month = 11) => new Date(2026, month, day, 12, 30).getTime();

function pay(
  amountCents: number,
  method: SalePayment["method"],
  when: number,
  reference = null as string | null,
): SalePayment {
  return { at: when, amountCents, method, byName: "Mamá", reference };
}

function sale(id: string, extra: Partial<Sale> = {}): Sale {
  return {
    id,
    folio: id,
    locationId: "main",
    locationName: "Bodega principal",
    origin: "quick",
    originId: null,
    status: "completed",
    customerId: null,
    customerName: null,
    customerPhone: null,
    lines: [],
    extraLines: [],
    discountCents: 0,
    discountReason: null,
    totalCents: 11_600,
    paidCents: 11_600,
    payments: [],
    paymentAlert: null,
    onlineCheckout: null,
    pointCharge: null,
    refundLog: [],
    notes: null,
    soldBy: "u1",
    soldByName: "Mamá",
    createdAt: at(3),
    cancelledAt: null,
    cancelledByName: null,
    cancelReason: null,
    shareToken: null,
    shareLog: [],
    ...extra,
  };
}

function settlement(extra: Partial<PaymentSettlement>): PaymentSettlement {
  return {
    id: "s",
    locationId: "main",
    matched: true,
    intentId: null,
    target: null,
    folio: null,
    description: "payment",
    sourceId: "mp-1",
    grossCents: 11_600,
    feeCents: 400,
    taxesCents: 50,
    netCents: 11_150,
    releasedAt: at(10),
    paymentMethodType: null,
    ...extra,
  };
}

describe("reporte para el contador", () => {
  it("una fila por venta del mes con IVA desglosado, cobro por método y canceladas marcadas", () => {
    const rows = accountantSalesRows(
      [
        sale("V-0002", {
          createdAt: at(5),
          customerName: "Charly",
          totalCents: 11_600,
          paidCents: 6_000,
          discountCents: 1_000,
          extraLines: [
            { lineId: "e", description: "Envío", qty: 1, unitPriceCents: 500, kind: "shipping" },
          ],
          payments: [pay(5_000, "cash", at(5)), pay(1_000, "card", at(6))],
        }),
        sale("V-0001", { status: "cancelled", paidCents: 0 }),
        sale("V-0000", { createdAt: at(30, 10) }),
      ],
      DEC,
      16,
    );
    expect(rows.map((row) => row.folio)).toEqual(["V-0001", "V-0002"]);
    expect(rows[0]).toMatchObject({
      estado: "Cancelada",
      saldo: "0.00",
      cliente: "Público en general",
    });
    expect(rows[1]).toMatchObject({
      cliente: "Charly",
      subtotal_sin_iva: "100.00",
      iva: "16.00",
      descuento: "10.00",
      envio: "5.00",
      total: "116.00",
      efectivo: "50.00",
      tarjeta: "10.00",
      saldo: "56.00",
      estado: "Completada",
    });
  });

  it("con tasa 0 el IVA sale en cero", () => {
    const [row] = accountantSalesRows([sale("V-1")], DEC, 0);
    expect(row).toMatchObject({ subtotal_sin_iva: "116.00", iva: "0.00" });
  });

  it("pagos por fecha de cobro: abonos a ventas viejas, reembolsos en negativo y anticipos sin venta", () => {
    const rows = accountantPaymentRows(
      [
        sale("V-1", {
          createdAt: at(20, 10),
          payments: [pay(5_000, "cash", at(20, 10)), pay(6_600, "transfer", at(2), "SPEI-9")],
        }),
        sale("V-2", {
          payments: [pay(11_600, "online", at(3), "mp-1"), pay(-11_600, "online", at(4), "mp-1")],
        }),
      ],
      [
        {
          folio: "C-1",
          locationId: "main",
          locationName: "Bodega principal",
          customerName: "Héctor",
          saleId: null,
          payments: [pay(2_000, "cash", at(7))],
        },
        {
          folio: "C-2",
          locationId: "main",
          customerName: null,
          saleId: "V-1",
          payments: [pay(5_000, "cash", at(8))],
        },
      ],
      DEC,
      [
        settlement({}),
        settlement({
          id: "r",
          description: "refund",
          grossCents: -11_600,
          feeCents: 0,
          taxesCents: 0,
          netCents: -11_600,
          releasedAt: at(12),
        }),
      ],
    );
    expect(rows.map((row) => [row.folio, row.monto])).toEqual([
      ["V-1", "66.00"],
      ["V-2", "116.00"],
      ["V-2", "-116.00"],
      ["C-1", "20.00"],
    ]);
    expect(rows[0]).toMatchObject({
      metodo: "Transferencia",
      referencia: "SPEI-9",
      comision_mp: "",
    });
    expect(rows[1]).toMatchObject({ comision_mp: "4.00", impuestos_mp: "0.50", neto_mp: "111.50" });
    expect(rows[2]).toMatchObject({ documento: "Venta · reembolso", neto_mp: "-116.00" });
    expect(rows[3]).toMatchObject({ documento: "Anticipo de cotización", cliente: "Héctor" });
  });

  it("el cuadre de otra ubicación no se cruza", () => {
    expect(
      depositFor({ method: "online", reference: "mp-1", amountCents: 100 }, "p1", [settlement({})]),
    ).toBeNull();
    expect(
      depositFor({ method: "cash", reference: "mp-1", amountCents: 100 }, "main", [settlement({})]),
    ).toBeNull();
  });

  it("totales y meses", () => {
    const sales = [sale("V-1"), sale("V-2", { status: "cancelled" })];
    const payments = accountantPaymentRows(
      sales.slice(0, 1).map((item) => ({ ...item, payments: [pay(11_600, "cash", at(3))] })),
      [],
      DEC,
      [],
    );
    expect(accountantTotals(sales, payments, DEC)).toEqual({
      sales: 2,
      cancelled: 1,
      soldCents: 11_600,
      payments: 1,
      collectedCents: 11_600,
    });
    const months = recentMonths(at(15), 3);
    expect(months.map((month) => month.key)).toEqual(["2026-12", "2026-11", "2026-10"]);
    expect(months[0]).toMatchObject({ from: DEC.from, to: DEC.to });
    expect(csvPesos(-5)).toBe("-0.05");
  });
});
