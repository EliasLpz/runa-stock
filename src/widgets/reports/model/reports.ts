import type { Repair, StockEntry, StockMovement, MovementCost } from "@/entities/inventory";
import { CONDITIONS, type Condition } from "@/entities/inventory/model/schema";
import { saleShippingCents, type Sale, type SaleCost } from "@/entities/sale";

/**
 * Reportes del §5 calculados al vuelo por periodo (D-9.4). Funciones puras: reciben lo leído y
 * devuelven filas listas para tabla y CSV. Todo en centavos.
 */

const MAIN = "main";

function completed(sales: Sale[]) {
  return sales.filter((sale) => sale.status === "completed");
}

/** Lo que el punto le paga a la bodega por lo vendido: Σ piezas × precio a punto (D-7.9). */
function branchCostOf(sale: Sale) {
  return sale.lines.reduce(
    (sum, line) =>
      sum + line.consumption.reduce((s, entry) => s + entry.qty * entry.branchPriceCents, 0),
    0,
  );
}

export type BranchProfitRow = {
  locationId: string;
  locationName: string;
  sales: number;
  revenueCents: number;
  branchCostCents: number;
  profitCents: number;
  /** Ingreso por envíos (Fase 18.4, D-P11): aparte, fuera de lo vendido y de la ganancia. */
  shippingCents: number;
};

/** Ganancia del punto: Σ (precio final − precio a punto) de lo que vendió. */
export function branchProfit(sales: Sale[]): BranchProfitRow[] {
  const rows = new Map<string, BranchProfitRow>();
  for (const sale of completed(sales)) {
    if (sale.locationId === MAIN) continue;
    const row = rows.get(sale.locationId) ?? {
      locationId: sale.locationId,
      locationName: sale.locationName,
      sales: 0,
      revenueCents: 0,
      branchCostCents: 0,
      profitCents: 0,
      shippingCents: 0,
    };
    // Sólo lo que se pudo atar a una asignación tiene precio a punto.
    const tracked = sale.lines.reduce(
      (sum, line) =>
        sum + line.consumption.reduce((s, entry) => s + entry.qty, 0) * line.unitPriceCents,
      0,
    );
    const cost = branchCostOf(sale);
    const shipping = saleShippingCents(sale);
    row.sales += 1;
    row.revenueCents += sale.totalCents - shipping;
    row.shippingCents += shipping;
    row.branchCostCents += cost;
    row.profitCents += tracked - cost;
    rows.set(sale.locationId, row);
  }
  return [...rows.values()].sort((a, b) => b.profitCents - a.profitCents);
}

export type WarehouseProfitRow = {
  locationId: string;
  locationName: string;
  sales: number;
  /** En la principal, lo cobrado; en un punto, lo que el punto le debe a la bodega por lo vendido. */
  revenueCents: number;
  costCents: number;
  profitCents: number;
};

export type WarehouseProfit = {
  rows: WarehouseProfitRow[];
  repairsCents: number;
  revenueCents: number;
  costCents: number;
  profitCents: number;
  /** Alguna venta salió de un lote sin prorratear: su costo es provisional. */
  pendingCost: boolean;
  /** Envíos que cobró la principal (D-P11): ingreso aparte, no entra en la ganancia. */
  shippingCents: number;
};

/** Ganancia de la bodega: ingresos − costo de lo vendido − reparaciones del periodo. */
export function warehouseProfit(
  sales: Sale[],
  costs: SaleCost[],
  repairs: Repair[],
  range: { from: number; to: number },
): WarehouseProfit {
  const costById = new Map(costs.map((cost) => [cost.id, cost]));
  const rows = new Map<string, WarehouseProfitRow>();
  let pendingCost = false;
  let shippingCents = 0;
  for (const sale of completed(sales)) {
    const row = rows.get(sale.locationId) ?? {
      locationId: sale.locationId,
      locationName: sale.locationName,
      sales: 0,
      revenueCents: 0,
      costCents: 0,
      profitCents: 0,
    };
    const cost = costById.get(sale.id);
    if (cost?.pending) pendingCost = true;
    // El envío no es producto (D-P11): fuera del ingreso; en un punto es del punto.
    const shipping = sale.locationId === MAIN ? saleShippingCents(sale) : 0;
    shippingCents += shipping;
    const revenue = sale.locationId === MAIN ? sale.totalCents - shipping : branchCostOf(sale);
    row.sales += 1;
    row.revenueCents += revenue;
    row.costCents += cost?.totalCostCents ?? 0;
    row.profitCents = row.revenueCents - row.costCents;
    rows.set(sale.locationId, row);
  }
  const repairsCents = repairs
    .filter(
      (repair) =>
        repair.returnedAt !== null &&
        repair.returnedAt >= range.from &&
        repair.returnedAt < range.to,
    )
    .reduce((sum, repair) => sum + (repair.costCents ?? 0), 0);
  const list = [...rows.values()].sort((a, b) =>
    a.locationId === MAIN ? -1 : b.locationId === MAIN ? 1 : b.profitCents - a.profitCents,
  );
  const revenueCents = list.reduce((sum, row) => sum + row.revenueCents, 0);
  const costCents = list.reduce((sum, row) => sum + row.costCents, 0);
  return {
    rows: list,
    repairsCents,
    revenueCents,
    costCents,
    profitCents: revenueCents - costCents - repairsCents,
    pendingCost,
    shippingCents,
  };
}

export type InventoryRow = {
  locationId: string;
  byCondition: Record<Condition, number>;
  total: number;
};

/** Piezas por ubicación y condición (lo vendido y lo dado de baja ya no está en `stock`). */
export function inventoryByLocation(stock: StockEntry[]): InventoryRow[] {
  const rows = new Map<string, InventoryRow>();
  for (const entry of stock) {
    if (entry.qty <= 0) continue;
    const row =
      rows.get(entry.locationId) ??
      ({
        locationId: entry.locationId,
        byCondition: Object.fromEntries(CONDITIONS.map((c) => [c, 0])) as Record<Condition, number>,
        total: 0,
      } satisfies InventoryRow);
    row.byCondition[entry.condition] += entry.qty;
    row.total += entry.qty;
    rows.set(entry.locationId, row);
  }
  return [...rows.values()].sort((a, b) =>
    a.locationId === MAIN ? -1 : b.locationId === MAIN ? 1 : b.total - a.total,
  );
}

export type ShrinkRow = {
  supplierId: string | null;
  receivedQty: number;
  scrapReceivedQty: number;
  writtenOffQty: number;
  writeOffCostCents: number;
  /** (llegó como merma o piezas + bajas) / recibido, en %. `null` sin recepciones. */
  shrinkPct: number | null;
};

const SCRAP: Condition[] = ["scrap", "parts"];

/** Merma por proveedor del producto: lo que llegó como merma más lo que se dio de baja. */
export function shrinkBySupplier(
  movements: StockMovement[],
  costs: MovementCost[],
  supplierOf: (productId: string) => string | null,
): ShrinkRow[] {
  const costById = new Map(costs.map((cost) => [cost.id, cost.costCents]));
  const rows = new Map<string, ShrinkRow>();
  const rowOf = (productId: string | null) => {
    const supplierId = productId ? supplierOf(productId) : null;
    const key = supplierId ?? "";
    const row = rows.get(key) ?? {
      supplierId,
      receivedQty: 0,
      scrapReceivedQty: 0,
      writtenOffQty: 0,
      writeOffCostCents: 0,
      shrinkPct: null,
    };
    rows.set(key, row);
    return row;
  };
  for (const movement of movements) {
    if (movement.type === "receive" || movement.type === "receive_undo") {
      const row = rowOf(movement.productId);
      const sign = movement.type === "receive" ? 1 : -1;
      row.receivedQty += sign * movement.qty;
      if (movement.condition && SCRAP.includes(movement.condition)) {
        row.scrapReceivedQty += sign * movement.qty;
      }
    } else if (movement.type === "write_off") {
      const row = rowOf(movement.productId);
      row.writtenOffQty += movement.qty;
      row.writeOffCostCents += costById.get(movement.id) ?? 0;
    }
  }
  return [...rows.values()]
    .map((row) => ({
      ...row,
      shrinkPct:
        row.receivedQty > 0
          ? Math.round(((row.scrapReceivedQty + row.writtenOffQty) * 1000) / row.receivedQty) / 10
          : null,
    }))
    .sort((a, b) => (b.shrinkPct ?? -1) - (a.shrinkPct ?? -1));
}

export type SellerRow = {
  locationId: string;
  locationName: string;
  sellerId: string;
  sellerName: string;
  sales: number;
  pieces: number;
  totalCents: number;
  averageCents: number;
};

/** Ventas por vendedor y ubicación (`soldBy`). */
export function salesBySeller(sales: Sale[]): SellerRow[] {
  const rows = new Map<string, SellerRow>();
  for (const sale of completed(sales)) {
    const key = `${sale.locationId}|${sale.soldBy}`;
    const row = rows.get(key) ?? {
      locationId: sale.locationId,
      locationName: sale.locationName,
      sellerId: sale.soldBy,
      sellerName: sale.soldByName ?? "—",
      sales: 0,
      pieces: 0,
      totalCents: 0,
      averageCents: 0,
    };
    row.sales += 1;
    row.pieces += sale.lines.reduce((sum, line) => sum + line.qty, 0);
    row.totalCents += sale.totalCents;
    row.averageCents = Math.round(row.totalCents / row.sales);
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => b.totalCents - a.totalCents);
}

export type MonthRow = {
  key: string;
  label: string;
  sales: number;
  /** Con costos: ingreso de la bodega (como en su ganancia). Sin costos: lo cobrado. */
  revenueCents: number;
  costCents: number;
  repairsCents: number;
  profitCents: number;
};

/**
 * Desglose mes a mes del periodo (Ajustes 2: "si veo un año, que salga mes por mes"). Con costos
 * repite la ganancia de la bodega por mes; sin ellos, cuántas ventas y cuánto se cobró.
 */
export function monthlyBreakdown(
  sales: Sale[],
  costs: SaleCost[],
  repairs: Repair[],
  buckets: Array<{ key: string; label: string; from: number; to: number }>,
  withCosts: boolean,
): MonthRow[] {
  return buckets.map((bucket) => {
    const inBucket = sales.filter(
      (sale) => sale.createdAt >= bucket.from && sale.createdAt < bucket.to,
    );
    if (withCosts) {
      const profit = warehouseProfit(inBucket, costs, repairs, bucket);
      return {
        key: bucket.key,
        label: bucket.label,
        sales: profit.rows.reduce((sum, row) => sum + row.sales, 0),
        revenueCents: profit.revenueCents,
        costCents: profit.costCents,
        repairsCents: profit.repairsCents,
        profitCents: profit.profitCents,
      };
    }
    const done = completed(inBucket);
    return {
      key: bucket.key,
      label: bucket.label,
      sales: done.length,
      revenueCents: done.reduce((sum, sale) => sum + sale.totalCents, 0),
      costCents: 0,
      repairsCents: 0,
      profitCents: 0,
    };
  });
}
