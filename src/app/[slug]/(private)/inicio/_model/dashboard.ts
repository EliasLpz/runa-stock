import {
  DEFAULT_LOW_STOCK_MIN,
  isLow,
  SELLABLE_CONDITIONS,
  type StockEntry,
} from "@/entities/inventory";
import type { PurchaseOrder } from "@/entities/purchase-order";
import type { Quotation } from "@/entities/quotation";
import type { Sale } from "@/entities/sale";

/**
 * Cuentas del tablero de Inicio. Funciones puras sobre lo que ya leen las pantallas de cada
 * módulo: el tablero no estrena consultas ni permisos, sólo resume.
 */

/** Sin mínimo propio, un producto "se está acabando" con esto o menos (Fase 24: ver Existencias). */
export const LOW_STOCK_UNITS = DEFAULT_LOW_STOCK_MIN;

export type SalesSummary = { count: number; totalCents: number };

export function summarizeSales(sales: Sale[], sinceMs: number): SalesSummary {
  let count = 0;
  let totalCents = 0;
  for (const sale of sales) {
    if (sale.status !== "completed" || sale.createdAt < sinceMs) continue;
    count += 1;
    totalCents += sale.totalCents;
  }
  return { count, totalCents };
}

export type LowStockRow = { productId: string; qty: number; min: number };

/**
 * Productos que ya tuvieron existencias y hoy están en su mínimo o abajo para vender en las
 * ubicaciones dadas (todas las de venta si `locationIds` es null). El mínimo es el de cada producto
 * (Fase 24) o `LOW_STOCK_UNITS`; con 0 no sale. Lo que nunca se ha recibido no cuenta: un catálogo
 * recién capturado no es un catálogo "agotado".
 */
export function lowStock(
  stock: StockEntry[],
  isStockLocation: (locationId: string) => boolean,
  locationIds: string[] | null,
  minFor: (productId: string) => number = () => LOW_STOCK_UNITS,
): LowStockRow[] {
  const totals = new Map<string, number>();
  for (const entry of stock) {
    if (!isStockLocation(entry.locationId)) continue;
    if (locationIds && !locationIds.includes(entry.locationId)) continue;
    const sellable = SELLABLE_CONDITIONS.includes(entry.condition) ? Math.max(entry.qty, 0) : 0;
    totals.set(entry.productId, (totals.get(entry.productId) ?? 0) + sellable);
  }
  return [...totals]
    .map(([productId, qty]) => ({ productId, qty, min: minFor(productId) }))
    .filter((row) => isLow(row.qty, row.min))
    .sort((a, b) => a.qty - b.qty);
}

/** Cotizaciones que siguen abiertas: borrador o emitida sin respuesta. */
export function pendingQuotations(quotations: Quotation[]): Quotation[] {
  return quotations
    .filter((quotation) => quotation.status === "draft" || quotation.status === "sent")
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Órdenes de compra con mercancía por llegar. */
export function ordersToReceive(orders: PurchaseOrder[]): PurchaseOrder[] {
  return orders
    .filter((order) => order.status !== "closed")
    .sort((a, b) => a.purchasedAt - b.purchasedAt);
}

/** Piezas que faltan por recibir en una orden (las líneas de lote no cuentan piezas). */
export function pendingUnits(order: PurchaseOrder): number {
  return order.lines.reduce(
    (sum, line) => sum + (line.qty === null ? 0 : Math.max(line.qty - line.receivedQty, 0)),
    0,
  );
}
