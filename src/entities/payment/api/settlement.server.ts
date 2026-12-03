import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { InventoryError, text, type Data } from "@/entities/inventory/server";
import { serverNow } from "@/shared/lib/server-clock";
import { parseExternalReference } from "../model/intent";
import { PaymentProviderError, type PaymentProvider } from "../model/provider";
import {
  parseReleaseReport,
  settlementRowId,
  type ReleaseRow,
  type SettlementPeriod,
} from "../model/settlement";
import { loadFreshTokens, loadPaymentAccount } from "./accounts.server";

/**
 * Cuadre contra lo depositado (Fase 22, D-22.4 a D-22.7): pedir el reporte de liberaciones de la
 * cuenta de una ubicación y, cuando esté listo, guardarlo renglón por renglón casado con sus ventas.
 */

type ResolveProvider = (id: string) => PaymentProvider | null;
const DAY_MS = 24 * 60 * 60 * 1000;

type ReportProvider = PaymentProvider &
  Required<
    Pick<PaymentProvider, "requestReleaseReport" | "getReleaseReportTask" | "downloadReleaseReport">
  >;

function root(db: Firestore, workspaceId: string) {
  return db.collection("workspaces").doc(workspaceId);
}

async function reportProvider(
  db: Firestore,
  input: { workspaceId: string; locationId: string; resolveProvider: ResolveProvider },
) {
  const account = await loadPaymentAccount(db, input.workspaceId, input.locationId);
  if (!account || account.status === "disconnected") {
    throw new InventoryError(409, "Esta ubicación no tiene una cuenta de Mercado Pago conectada");
  }
  const provider = input.resolveProvider(account.provider);
  if (
    !provider?.requestReleaseReport ||
    !provider.getReleaseReportTask ||
    !provider.downloadReleaseReport
  ) {
    throw new PaymentProviderError("La cuenta conectada no da reporte de depósitos", 409);
  }
  const { tokens } = await loadFreshTokens(db, provider, input);
  return { provider: provider as ReportProvider, tokens };
}

/** "Pedir a Mercado Pago" (D-22.4): el reporte de los últimos `days` días. */
export async function requestSettlementReport(
  db: Firestore,
  input: {
    workspaceId: string;
    locationId: string;
    days: SettlementPeriod;
    resolveProvider: ResolveProvider;
    actorName: string | null;
  },
): Promise<{ taskId: string; beginDate: number; endDate: number }> {
  const { provider, tokens } = await reportProvider(db, input);
  const endDate = serverNow();
  const beginDate = endDate - input.days * DAY_MS;
  const { taskId } = await provider.requestReleaseReport(tokens, { beginDate, endDate });
  await root(db, input.workspaceId)
    .collection("paymentSettlementRuns")
    .doc(input.locationId)
    .set({
      provider: provider.id,
      taskId,
      beginDate,
      endDate,
      status: "requested",
      requestedAt: endDate,
      requestedByName: input.actorName?.slice(0, 80) ?? null,
      processedAt: null,
      rows: 0,
      matchedRows: 0,
      error: null,
    });
  return { taskId, beginDate, endDate };
}

type IntentInfo = {
  id: string;
  target: { kind: "sale" | "quotation"; id: string } | null;
};

function intentInfo(id: string, data: Data): IntentInfo {
  const target = data.target as Data | undefined;
  const kind = text(target?.kind);
  const targetId = text(target?.id);
  const orderSale = text(data.orderSaleId);
  return {
    id,
    target:
      (kind === "sale" || kind === "quotation") && targetId
        ? { kind, id: targetId }
        : orderSale
          ? { kind: "sale", id: orderSale }
          : null,
  };
}

/**
 * "Revisar" (D-22.5): si Mercado Pago ya armó el reporte, lo baja y guarda cada renglón liberado.
 * Un renglón es de Runa si su `EXTERNAL_REFERENCE` es `{wid}_{intento}` de esta ubicación o si su
 * orden es la de un intento de aquí; lo demás queda como "otros movimientos".
 */
export async function processSettlementReport(
  db: Firestore,
  input: { workspaceId: string; locationId: string; resolveProvider: ResolveProvider },
): Promise<{ status: "processing" | "ready" | "failed"; rows: number; matchedRows: number }> {
  const { workspaceId, locationId } = input;
  const runRef = root(db, workspaceId).collection("paymentSettlementRuns").doc(locationId);
  const run = (await runRef.get()).data();
  if (!run?.taskId) throw new InventoryError(409, "Primero pide el reporte a Mercado Pago");
  const { provider, tokens } = await reportProvider(db, input);
  const task = await provider.getReleaseReportTask(tokens, String(run.taskId));
  const now = serverNow();
  if (task.failed) {
    await runRef.update({
      status: "failed",
      processedAt: now,
      error: "Mercado Pago no armó el reporte",
    });
    return { status: "failed", rows: 0, matchedRows: 0 };
  }
  if (!task.fileName) return { status: "processing", rows: 0, matchedRows: 0 };
  const rows = parseReleaseReport(await provider.downloadReleaseReport(tokens, task.fileName));

  // Intentos de esta ubicación: por id (referencia) y por orden (checkoutId).
  const intents = await db
    .collection("paymentIntents")
    .where("workspaceId", "==", workspaceId)
    .where("locationId", "==", locationId)
    .get();
  const byIntentId = new Map<string, IntentInfo>();
  const byCheckout = new Map<string, IntentInfo>();
  for (const doc of intents.docs) {
    const data = doc.data();
    const intentId = doc.id.slice(workspaceId.length + 2);
    const info = intentInfo(intentId, data);
    byIntentId.set(intentId, info);
    if (text(data.checkoutId)) byCheckout.set(String(data.checkoutId), info);
  }
  const match = (row: ReleaseRow): IntentInfo | null => {
    const reference = parseExternalReference(row.externalReference);
    if (reference?.workspaceId === workspaceId) {
      const found = byIntentId.get(reference.intentId);
      if (found) return found;
    }
    return byCheckout.get(row.orderMp) ?? byCheckout.get(row.sourceId) ?? null;
  };

  // Folios de los documentos casados (una lectura por documento).
  const matched = rows.map((row) => ({ row, info: match(row) }));
  const folios = new Map<string, string | null>();
  await Promise.all(
    [
      ...new Set(
        matched.flatMap(({ info }) =>
          info?.target ? [`${info.target.kind}:${info.target.id}`] : [],
        ),
      ),
    ].map(async (key) => {
      const [kind, id] = key.split(":") as ["sale" | "quotation", string];
      const data = (
        await root(db, workspaceId)
          .collection(kind === "sale" ? "sales" : "quotations")
          .doc(id)
          .get()
      ).data();
      folios.set(key, text(data?.folio));
    }),
  );

  const collection = root(db, workspaceId).collection("paymentSettlements");
  for (let start = 0; start < matched.length; start += 400) {
    const batch = db.batch();
    for (const { row, info } of matched.slice(start, start + 400)) {
      batch.set(collection.doc(`${locationId}_${settlementRowId(row)}`), {
        locationId,
        matched: info !== null,
        intentId: info?.id ?? null,
        target: info?.target ?? null,
        folio: info?.target ? (folios.get(`${info.target.kind}:${info.target.id}`) ?? null) : null,
        description: row.description,
        sourceId: row.sourceId,
        grossCents: row.grossCents,
        feeCents: row.feeCents,
        taxesCents: row.taxesCents,
        netCents: row.netCents,
        releasedAt: row.date,
        paymentMethodType: row.paymentMethodType,
        runAt: now,
      });
    }
    await batch.commit();
  }
  const matchedRows = matched.filter(({ info }) => info !== null).length;
  await runRef.update({
    status: "ready",
    processedAt: now,
    rows: rows.length,
    matchedRows,
    error: null,
  });
  return { status: "ready", rows: rows.length, matchedRows };
}
