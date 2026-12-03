import { z } from "zod";

/**
 * Cuadre contra lo que deposita el proveedor (Fase 22, D-22.4 a D-22.6). Mercado Pago no da la
 * comisión ni el depósito en la orden; sí en su **reporte de dinero liberado**, un CSV que se pide y
 * se baja después. Aquí, sin I/O: leer el CSV y quedarse con los renglones liberados.
 */

/** Las columnas que Runa necesita del reporte (se agregan a la configuración de la cuenta). */
export const RELEASE_REPORT_COLUMNS = [
  "DATE",
  "SOURCE_ID",
  "EXTERNAL_REFERENCE",
  "ORDER_MP",
  "RECORD_TYPE",
  "DESCRIPTION",
  "GROSS_AMOUNT",
  "MP_FEE_AMOUNT",
  "FINANCING_FEE_AMOUNT",
  "TAXES_AMOUNT",
  "NET_CREDIT_AMOUNT",
  "NET_DEBIT_AMOUNT",
  "PAYMENT_METHOD_TYPE",
] as const;

export const SETTLEMENT_PERIODS = [7, 30, 90] as const;
export type SettlementPeriod = (typeof SETTLEMENT_PERIODS)[number];

/** Un renglón liberado, ya en centavos. Las comisiones e impuestos van en positivo. */
export type ReleaseRow = {
  date: number;
  sourceId: string;
  externalReference: string;
  orderMp: string;
  description: string;
  grossCents: number;
  feeCents: number;
  taxesCents: number;
  /** Lo que sumó (o restó, negativo) al dinero disponible. */
  netCents: number;
  paymentMethodType: string | null;
};

/** Separa una línea CSV respetando comillas ("a;b" y comillas dobles escapadas). */
function splitLine(line: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]!;
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === separator) {
      cells.push(cell);
      cell = "";
    } else cell += char;
  }
  cells.push(cell);
  return cells.map((value) => value.trim());
}

/** "1234.56", "-12,30", "1,234.56" → centavos. Vacío o raro = 0. */
export function amountToCents(value: string | undefined): number {
  if (!value) return 0;
  let clean = value.replace(/[\s$]/g, "");
  if (clean.includes(",") && clean.includes(".")) clean = clean.replace(/,/g, "");
  else if (clean.includes(",")) clean = clean.replace(",", ".");
  const number = Number(clean);
  return Number.isFinite(number) ? Math.round(number * 100) : 0;
}

const normalizeHeader = (value: string) =>
  value
    .replace(/^﻿/, "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_");

/**
 * Lee el CSV del reporte de liberaciones y regresa sólo los renglones `release` (los saldos y
 * retiros no son de ninguna venta). El separador sale del encabezado (`;` o `,`).
 */
export function parseReleaseReport(csv: string): ReleaseRow[] {
  const lines = csv.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length < 2) return [];
  const header = lines[0]!;
  const separator = header.split(";").length >= header.split(",").length ? ";" : ",";
  const columns = splitLine(header, separator).map(normalizeHeader);
  const rows: ReleaseRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitLine(line, separator);
    const get = (name: string) => {
      const index = columns.indexOf(name);
      return index >= 0 ? (cells[index] ?? "") : "";
    };
    const recordType = get("RECORD_TYPE").toLowerCase();
    if (recordType && recordType !== "release") continue;
    const date = Date.parse(get("DATE"));
    const sourceId = get("SOURCE_ID");
    if (!sourceId || Number.isNaN(date)) continue;
    rows.push({
      date,
      sourceId,
      externalReference: get("EXTERNAL_REFERENCE"),
      orderMp: get("ORDER_MP"),
      description: get("DESCRIPTION").toLowerCase() || "payment",
      grossCents: amountToCents(get("GROSS_AMOUNT")),
      feeCents:
        Math.abs(amountToCents(get("MP_FEE_AMOUNT"))) +
        Math.abs(amountToCents(get("FINANCING_FEE_AMOUNT"))),
      taxesCents: Math.abs(amountToCents(get("TAXES_AMOUNT"))),
      netCents: amountToCents(get("NET_CREDIT_AMOUNT")) - amountToCents(get("NET_DEBIT_AMOUNT")),
      paymentMethodType: get("PAYMENT_METHOD_TYPE") || null,
    });
  }
  return rows;
}

/** Id estable del renglón: correr el mismo periodo dos veces no duplica (D-22.5). */
export function settlementRowId(row: Pick<ReleaseRow, "sourceId" | "description" | "date">) {
  return `${row.sourceId}_${row.description}_${row.date}`
    .replace(/[^A-Za-z0-9_-]/g, "-")
    .slice(0, 200);
}

export const SETTLEMENT_KIND_LABELS: Record<string, string> = {
  payment: "Cobro",
  refund: "Reembolso",
  chargeback: "Contracargo",
  mediation: "Disputa",
  mediation_cancel: "Disputa cancelada",
};

export function settlementKindLabel(description: string): string {
  return SETTLEMENT_KIND_LABELS[description] ?? description.replace(/_/g, " ");
}

/** `paymentSettlements/{rowId}` (sólo el admin de la ubicación, lo escribe el servidor). */
export const paymentSettlementSchema = z.object({
  id: z.string(),
  locationId: z.string(),
  matched: z.boolean(),
  intentId: z.string().nullable().default(null),
  target: z
    .object({ kind: z.enum(["sale", "quotation"]), id: z.string() })
    .nullable()
    .default(null)
    .catch(null),
  folio: z.string().nullable().default(null),
  description: z.string(),
  sourceId: z.string(),
  grossCents: z.number().int(),
  feeCents: z.number().int(),
  taxesCents: z.number().int(),
  netCents: z.number().int(),
  releasedAt: z.number(),
  paymentMethodType: z.string().nullable().default(null),
});
export type PaymentSettlement = z.infer<typeof paymentSettlementSchema>;

export const SETTLEMENT_RUN_STATUSES = ["requested", "ready", "failed"] as const;

/** `paymentSettlementRuns/{locationId}`: el último reporte pedido y cómo quedó. */
export const settlementRunSchema = z.object({
  locationId: z.string(),
  provider: z.string(),
  taskId: z.string(),
  beginDate: z.number(),
  endDate: z.number(),
  status: z.enum(SETTLEMENT_RUN_STATUSES).catch("requested"),
  requestedAt: z.number(),
  requestedByName: z.string().nullable().default(null),
  processedAt: z.number().nullable().default(null),
  rows: z.number().int().default(0),
  matchedRows: z.number().int().default(0),
  error: z.string().nullable().default(null),
});
export type SettlementRun = z.infer<typeof settlementRunSchema>;

export type SettlementTotals = {
  grossCents: number;
  feeCents: number;
  taxesCents: number;
  netCents: number;
  otherNetCents: number;
  count: number;
};

/** Totales del periodo (D-22.6): lo de Runa y, aparte, lo que no es de Runa. */
export function settlementTotals(rows: PaymentSettlement[]): SettlementTotals {
  const totals: SettlementTotals = {
    grossCents: 0,
    feeCents: 0,
    taxesCents: 0,
    netCents: 0,
    otherNetCents: 0,
    count: 0,
  };
  for (const row of rows) {
    if (!row.matched) {
      totals.otherNetCents += row.netCents;
      continue;
    }
    totals.count += 1;
    totals.grossCents += row.grossCents;
    totals.feeCents += row.feeCents;
    totals.taxesCents += row.taxesCents;
    totals.netCents += row.netCents;
  }
  return totals;
}
