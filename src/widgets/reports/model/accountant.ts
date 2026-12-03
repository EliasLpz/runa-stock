import type { PaymentSettlement } from "@/entities/payment";
import { includedTaxCents } from "@/entities/pdf-settings";
import {
  PAYMENT_METHOD_LABELS,
  SALE_STATUS_LABELS,
  saleBalanceCents,
  saleShippingCents,
  type PaymentMethod,
  type Sale,
  type SalePayment,
} from "@/entities/sale";

/**
 * Reporte para tu contador (Fase 24, D-24.8 a D-24.10): dos archivos del mes, uno con una fila por
 * venta y otro con una fila por abono. Puro: quien llama pasa lo que Reportes ya leyó.
 */

export type MonthRange = { from: number; to: number };

/** Lo que el archivo de pagos necesita de una cotización (sus anticipos antes de volverse venta). */
export type AccountantQuotation = {
  folio: string;
  locationId: string;
  locationName?: string | null;
  customerName: string | null;
  saleId: string | null;
  payments: SalePayment[];
};

const pad = (value: number) => String(value).padStart(2, "0");

/** `2026-12-03 14:05`, en la hora del navegador (la misma con la que se arma el mes). */
export function csvDate(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** Pesos con punto decimal y sin separador de miles: Excel los suma sin pelear. */
export const csvPesos = (cents: number) => (cents / 100).toFixed(2);

const inMonth = (at: number, range: MonthRange) => at >= range.from && at < range.to;

export type AccountantSaleRow = {
  fecha: string;
  folio: string;
  ubicacion: string;
  cliente: string;
  subtotal_sin_iva: string;
  iva: string;
  descuento: string;
  envio: string;
  total: string;
  efectivo: string;
  tarjeta: string;
  transferencia: string;
  en_linea: string;
  otro: string;
  saldo: string;
  estado: string;
};

export const ACCOUNTANT_SALE_COLUMNS: Array<{ key: keyof AccountantSaleRow; label: string }> = [
  { key: "fecha", label: "Fecha" },
  { key: "folio", label: "Folio" },
  { key: "ubicacion", label: "Ubicación" },
  { key: "cliente", label: "Cliente" },
  { key: "subtotal_sin_iva", label: "Subtotal sin IVA" },
  { key: "iva", label: "IVA" },
  { key: "descuento", label: "Descuento" },
  { key: "envio", label: "Envío" },
  { key: "total", label: "Total" },
  { key: "efectivo", label: "Efectivo" },
  { key: "tarjeta", label: "Tarjeta" },
  { key: "transferencia", label: "Transferencia" },
  { key: "en_linea", label: "En línea" },
  { key: "otro", label: "Otro" },
  { key: "saldo", label: "Saldo" },
  { key: "estado", label: "Estado" },
];

/** Lo cobrado de una venta por método (los reembolsos restan). */
export function paidByMethod(payments: SalePayment[]): Record<PaymentMethod, number> {
  const totals: Record<PaymentMethod, number> = {
    cash: 0,
    card: 0,
    transfer: 0,
    other: 0,
    online: 0,
  };
  for (const payment of payments) totals[payment.method] += payment.amountCents;
  return totals;
}

/**
 * Una fila por venta hecha en el mes, también las canceladas (marcadas). El IVA sale del total con
 * la tasa de Ajustes → PDF (precios con IVA incluido); con tasa 0 sale en cero.
 */
export function accountantSalesRows(
  sales: Sale[],
  range: MonthRange,
  taxPct: number,
): AccountantSaleRow[] {
  return sales
    .filter((sale) => inMonth(sale.createdAt, range))
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((sale) => {
      const tax = includedTaxCents(sale.totalCents, taxPct);
      const paid = paidByMethod(sale.payments);
      return {
        fecha: csvDate(sale.createdAt),
        folio: sale.folio,
        ubicacion: sale.locationName,
        cliente: sale.customerName ?? "Público en general",
        subtotal_sin_iva: csvPesos(sale.totalCents - tax),
        iva: csvPesos(tax),
        descuento: csvPesos(sale.discountCents),
        envio: csvPesos(saleShippingCents(sale)),
        total: csvPesos(sale.totalCents),
        efectivo: csvPesos(paid.cash),
        tarjeta: csvPesos(paid.card),
        transferencia: csvPesos(paid.transfer),
        en_linea: csvPesos(paid.online),
        otro: csvPesos(paid.other),
        saldo: csvPesos(sale.status === "cancelled" ? 0 : saleBalanceCents(sale)),
        estado: SALE_STATUS_LABELS[sale.status],
      };
    });
}

export type AccountantPaymentRow = {
  /** Para ordenar y sumar; no van al archivo (sólo salen las columnas). */
  at: number;
  cents: number;
  fecha: string;
  folio: string;
  documento: string;
  ubicacion: string;
  cliente: string;
  metodo: string;
  monto: string;
  referencia: string;
  registro: string;
  comision_mp: string;
  impuestos_mp: string;
  neto_mp: string;
  deposito_mp: string;
};

export const ACCOUNTANT_PAYMENT_COLUMNS: Array<{ key: keyof AccountantPaymentRow; label: string }> =
  [
    { key: "fecha", label: "Fecha de cobro" },
    { key: "folio", label: "Folio" },
    { key: "documento", label: "Documento" },
    { key: "ubicacion", label: "Ubicación" },
    { key: "cliente", label: "Cliente" },
    { key: "metodo", label: "Método" },
    { key: "monto", label: "Monto" },
    { key: "referencia", label: "Referencia" },
    { key: "registro", label: "Registró" },
    { key: "comision_mp", label: "Comisión Mercado Pago" },
    { key: "impuestos_mp", label: "Impuestos retenidos Mercado Pago" },
    { key: "neto_mp", label: "Neto Mercado Pago" },
    { key: "deposito_mp", label: "Fecha de depósito" },
  ];

type Deposit = { feeCents: number; taxesCents: number; netCents: number; releasedAt: number };

/**
 * Lo que Mercado Pago liberó de un pago en línea (Fase 22): los renglones del cuadre con su id y
 * el mismo signo (un cobro con los cobros, un reembolso con los reembolsos). `null` si no está.
 */
export function depositFor(
  payment: Pick<SalePayment, "method" | "reference" | "amountCents">,
  locationId: string,
  settlements: PaymentSettlement[],
): Deposit | null {
  if (payment.method !== "online" || !payment.reference) return null;
  const rows = settlements.filter(
    (row) =>
      row.locationId === locationId &&
      row.sourceId === payment.reference &&
      Math.sign(row.grossCents) === Math.sign(payment.amountCents),
  );
  if (rows.length === 0) return null;
  return rows.reduce<Deposit>(
    (sum, row) => ({
      feeCents: sum.feeCents + row.feeCents,
      taxesCents: sum.taxesCents + row.taxesCents,
      netCents: sum.netCents + row.netCents,
      releasedAt: Math.max(sum.releasedAt, row.releasedAt),
    }),
    { feeCents: 0, taxesCents: 0, netCents: 0, releasedAt: 0 },
  );
}

/**
 * Una fila por abono cobrado en el mes (los reembolsos en negativo), sin importar cuándo se hizo la
 * venta. Los anticipos de una cotización que todavía no es venta también cuentan; los de una que
 * ya es venta salen con la venta, para no contarlos dos veces.
 */
export function accountantPaymentRows(
  sales: Sale[],
  quotations: AccountantQuotation[],
  range: MonthRange,
  settlements: PaymentSettlement[],
): AccountantPaymentRow[] {
  type Source = {
    folio: string;
    documento: string;
    locationId: string;
    ubicacion: string;
    cliente: string;
    payments: SalePayment[];
  };
  const sources: Source[] = [
    ...sales.map((sale) => ({
      folio: sale.folio,
      documento: "Venta",
      locationId: sale.locationId,
      ubicacion: sale.locationName,
      cliente: sale.customerName ?? "Público en general",
      payments: sale.payments,
    })),
    ...quotations
      .filter((quotation) => quotation.saleId === null)
      .map((quotation) => ({
        folio: quotation.folio,
        documento: "Anticipo de cotización",
        locationId: quotation.locationId,
        ubicacion: quotation.locationName ?? "",
        cliente: quotation.customerName ?? "Público en general",
        payments: quotation.payments,
      })),
  ];
  const rows: AccountantPaymentRow[] = [];
  for (const source of sources) {
    for (const payment of source.payments) {
      if (!inMonth(payment.at, range) || payment.amountCents === 0) continue;
      const deposit = depositFor(payment, source.locationId, settlements);
      rows.push({
        at: payment.at,
        cents: payment.amountCents,
        fecha: csvDate(payment.at),
        folio: source.folio,
        documento: payment.amountCents < 0 ? `${source.documento} · reembolso` : source.documento,
        ubicacion: source.ubicacion,
        cliente: source.cliente,
        metodo: PAYMENT_METHOD_LABELS[payment.method],
        monto: csvPesos(payment.amountCents),
        referencia: payment.reference ?? "",
        registro: payment.byName ?? "",
        comision_mp: deposit ? csvPesos(deposit.feeCents) : "",
        impuestos_mp: deposit ? csvPesos(deposit.taxesCents) : "",
        neto_mp: deposit ? csvPesos(deposit.netCents) : "",
        deposito_mp: deposit ? csvDate(deposit.releasedAt) : "",
      });
    }
  }
  return rows.sort((a, b) => a.at - b.at);
}

/** Totales para la tarjeta: lo vendido (sin canceladas) y lo cobrado en el mes. */
export function accountantTotals(
  sales: Sale[],
  payments: AccountantPaymentRow[],
  range: MonthRange,
) {
  const own = sales.filter((sale) => inMonth(sale.createdAt, range));
  const active = own.filter((sale) => sale.status === "completed");
  return {
    sales: own.length,
    cancelled: own.length - active.length,
    soldCents: active.reduce((sum, sale) => sum + sale.totalCents, 0),
    payments: payments.length,
    collectedCents: payments.reduce((sum, row) => sum + row.cents, 0),
  };
}

/** Los últimos `count` meses (el actual primero) para elegir cuál mandar. */
export function recentMonths(now: number, count = 13) {
  const months: Array<{ key: string; from: number; to: number; label: string }> = [];
  const cursor = new Date(now);
  cursor.setDate(1);
  cursor.setHours(0, 0, 0, 0);
  const label = new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric" });
  for (let index = 0; index < count; index += 1) {
    const from = cursor.getTime();
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1).getTime();
    const text = label.format(from);
    months.push({
      key: `${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}`,
      from,
      to: next,
      label: text.charAt(0).toUpperCase() + text.slice(1),
    });
    cursor.setMonth(cursor.getMonth() - 1);
  }
  return months;
}
