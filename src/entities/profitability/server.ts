import "server-only";
import type { DocumentData, Firestore } from "firebase-admin/firestore";
import { productLabel } from "@/entities/inventory/server";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { lineCostCents, type LineKind } from "@/entities/purchase-order/model/schema";
import {
  orderProfitability,
  productProfitability,
  revenuePerPiece,
  supplierRanking,
  type ProfitFacts,
  type ProfitOrder,
  type SoldFact,
} from "@/shared/lib/profitability";
import type { ProfitabilityReport } from "./model/schema";

/** Punto de entrada **sólo de servidor** de la rentabilidad (FIX-2018). */
export type { ProfitabilityReport } from "./model/schema";

type Data = DocumentData;

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const str = (value: unknown) => (typeof value === "string" && value ? value : null);

type Portion = { layerId: string; qty: number; costCents: number };
type CostLine = { lineId: string; productId: string; costCents: number; portions?: Portion[] };

/**
 * Arma los hechos de la rentabilidad desde lo que ya existe (sin escrituras nuevas en ninguna
 * ruta): capas de costo (`stockCostLayers`) y series (`units` + `unitCosts`) dicen de qué línea
 * de compra es cada pieza; `saleCosts` guarda qué capas consumió cada venta; las ventas dan el
 * ingreso (D-10.1). Lee colecciones completas: para el tamaño de estas bodegas es una consulta
 * por colección y se hace bajo demanda, nunca en cada pantalla.
 */
export async function buildProfitabilityReport(
  db: Firestore,
  workspaceId: string,
  now = Date.now(),
): Promise<ProfitabilityReport> {
  const root = db.collection("workspaces").doc(workspaceId);
  const all = async (name: string) =>
    (await root.collection(name).get()).docs.map((document) => ({
      id: document.id,
      data: document.data() as Data,
    }));
  const [orderDocs, layerDocs, unitDocs, unitCostDocs, saleDocs, saleCostDocs, pricing, costs] =
    await Promise.all([
      all("purchaseOrders"),
      all("stockCostLayers"),
      all("units"),
      all("unitCosts"),
      all("sales"),
      all("saleCosts"),
      all("productPricing"),
      all("productCosts"),
    ]);
  const [productDocs, supplierDocs] = await Promise.all([all("products"), all("suppliers")]);

  const directPrice = new Map(
    pricing.map(({ id, data }) => [
      id,
      typeof data.directPriceCents === "number" ? data.directPriceCents : null,
    ]),
  );
  const projected = (productId: string, qty: number, condition: unknown) => {
    if (condition === "scrap") return 0;
    const price = directPrice.get(productId) ?? null;
    return price === null ? null : price * qty;
  };

  // Órdenes (las que ya se recibieron o se están recibiendo).
  const orders: ProfitOrder[] = orderDocs
    .filter(({ data }) => data.status !== "draft")
    .map(({ id, data }) => {
      const lines = (Array.isArray(data.lines) ? data.lines : []) as Data[];
      const profitLines = lines.map((line) => ({
        lineId: String(line.lineId),
        kind: (line.kind === "bundle" ? "bundle" : "item") as LineKind,
        label: str(line.label) ?? "",
        productId: str(line.productId),
        costCents: lineCostCents({
          kind: line.kind === "bundle" ? "bundle" : "item",
          qty: num(line.qty),
          unitCostCents: num(line.unitCostCents),
          bundleTotalCents: num(line.bundleTotalCents),
        }),
      }));
      const paid =
        typeof data.totalPaidCents === "number"
          ? data.totalPaidCents
          : profitLines.reduce((sum, line) => sum + line.costCents, 0);
      return {
        orderId: id,
        folio: str(data.folio) ?? id,
        supplierId: str(data.supplierId),
        purchasedAt: num(data.purchasedAt),
        paidCents: paid,
        lines: profitLines,
      };
    });

  const facts: ProfitFacts = { sold: [], remaining: [], received: [], repairs: [] };
  const layers = new Map(layerDocs.map(({ id, data }) => [id, data]));
  for (const [, layer] of layers) {
    const orderId = str(layer.purchaseOrderId);
    const lineId = str(layer.lineId);
    if (!orderId || !lineId) continue;
    const productId = String(layer.productId);
    const received = num(layer.qtyReceived);
    if (received > 0) {
      facts.received.push({
        orderId,
        lineId,
        qty: received,
        scrapQty: layer.condition === "scrap" ? received : 0,
      });
    }
    const remaining = num(layer.qtyRemaining);
    if (remaining > 0) {
      facts.remaining.push({
        orderId,
        lineId,
        productId,
        qty: remaining,
        projectedCents: projected(productId, remaining, layer.condition),
      });
    }
    if (num(layer.extraCostCents) !== 0) {
      facts.repairs.push({ orderId, lineId, cents: num(layer.extraCostCents) });
    }
  }

  const unitCosts = new Map(unitCostDocs.map(({ id, data }) => [id, data]));
  for (const { id, data: unit } of unitDocs) {
    const cost = unitCosts.get(id);
    const orderId = str(unit.purchaseOrderId) ?? str(cost?.purchaseOrderId);
    const lineId = str(unit.lineId) ?? str(cost?.lineId);
    if (!orderId || !lineId) continue;
    const productId = String(unit.productId);
    facts.received.push({ orderId, lineId, qty: 1, scrapQty: unit.condition === "scrap" ? 1 : 0 });
    if (unit.status !== "sold" && unit.status !== "written_off") {
      facts.remaining.push({
        orderId,
        lineId,
        productId,
        qty: 1,
        projectedCents: projected(productId, 1, unit.condition),
      });
    }
    if (num(cost?.repairCostsCents) !== 0) {
      facts.repairs.push({ orderId, lineId, cents: num(cost?.repairCostsCents) });
    }
  }

  // Ventas vigentes → piezas vendidas, ligadas a su línea de compra.
  const saleCosts = new Map(saleCostDocs.map(({ id, data }) => [id, data]));
  let unattributedQty = 0;
  for (const { id, data: sale } of saleDocs) {
    if (sale.status === "cancelled") continue;
    const cost = saleCosts.get(id);
    if (!cost || cost.cancelledAt) continue;
    const lines = (Array.isArray(sale.lines) ? sale.lines : []) as Data[];
    const extraLines = (Array.isArray(sale.extraLines) ? sale.extraLines : []) as Data[];
    const gross =
      lines.reduce((sum, line) => sum + num(line.qty) * num(line.unitPriceCents), 0) +
      extraLines.reduce((sum, line) => sum + num(line.qty) * num(line.unitPriceCents), 0);
    const discountRate = gross > 0 ? Math.min(1, num(sale.discountCents) / gross) : 0;
    const atMain = (str(sale.locationId) ?? MAIN_LOCATION_ID) === MAIN_LOCATION_ID;
    const costLines = (Array.isArray(cost.lines) ? cost.lines : []) as CostLine[];
    for (const line of lines) {
      const productId = String(line.productId);
      const perPiece = revenuePerPiece({
        atMain,
        unitPriceCents: num(line.unitPriceCents),
        refPriceCents: typeof line.refPriceCents === "number" ? line.refPriceCents : null,
        consumption: ((Array.isArray(line.consumption) ? line.consumption : []) as Data[]).map(
          (entry) => ({ qty: num(entry.qty), branchPriceCents: num(entry.branchPriceCents) }),
        ),
        discountRate,
      });
      const unitIds = (Array.isArray(line.unitIds) ? line.unitIds : []) as string[];
      let attributed = 0;
      const push = (fact: Omit<SoldFact, "productId">) => {
        facts.sold.push({ ...fact, productId });
        attributed += fact.qty;
      };
      if (unitIds.length > 0) {
        for (const unitId of unitIds) {
          const unitCost = unitCosts.get(unitId);
          const orderId = str(unitCost?.purchaseOrderId);
          const lineId = str(unitCost?.lineId);
          if (!orderId || !lineId) continue;
          push({
            orderId,
            lineId,
            qty: 1,
            revenueCents: perPiece,
            costCents: num(unitCost?.costCents) + num(unitCost?.repairCostsCents),
          });
        }
      } else {
        const costLine = costLines.find((entry) => entry.lineId === line.lineId);
        for (const portion of costLine?.portions ?? []) {
          const layer = layers.get(portion.layerId);
          const [parsedOrder, parsedLine] = portion.layerId.split("__");
          const orderId = str(layer?.purchaseOrderId) ?? str(parsedOrder);
          const lineId = str(layer?.lineId) ?? str(parsedLine);
          if (!orderId || !lineId) continue;
          push({
            orderId,
            lineId,
            qty: num(portion.qty),
            revenueCents: perPiece * num(portion.qty),
            costCents: num(portion.costCents),
          });
        }
      }
      unattributedQty += Math.max(0, num(line.qty) - attributed);
    }
  }

  const orderRows = orderProfitability(orders, facts);
  const productName = new Map(productDocs.map(({ id, data }) => [id, productLabel(data)]));
  const avgCost = new Map(
    costs.map(({ id, data }) => [
      id,
      typeof data.avgCostCents === "number" ? data.avgCostCents : null,
    ]),
  );
  const productIds = new Set([
    ...facts.sold.map((fact) => fact.productId),
    ...productDocs.filter(({ data }) => !data.archivedAt).map(({ id }) => id),
  ]);
  const products = productProfitability(
    [...productIds].map((productId) => ({
      productId,
      avgCostCents: avgCost.get(productId) ?? null,
      directPriceCents: directPrice.get(productId) ?? null,
    })),
    facts.sold,
  ).map((row) => ({ ...row, name: productName.get(row.productId) ?? row.productId }));
  const supplierName = new Map(supplierDocs.map(({ id, data }) => [id, str(data.name) ?? id]));
  const suppliers = supplierRanking(orderRows).map((row) => ({
    ...row,
    name: row.supplierId ? (supplierName.get(row.supplierId) ?? row.supplierId) : "Sin proveedor",
  }));
  return { generatedAt: now, orders: orderRows, products, suppliers, unattributedQty };
}
