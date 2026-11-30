import type { OrderProfit, ProductProfit, SupplierProfit } from "@/shared/lib/profitability";

/**
 * Reporte de rentabilidad (Fase 10) tal como lo devuelve `POST /api/reports/profitability`. Lo
 * calcula el servidor porque mezcla costos (sólo admin) con ventas y capas de toda la bodega.
 */
export type ProfitabilityReport = {
  generatedAt: number;
  orders: OrderProfit[];
  products: Array<ProductProfit & { name: string }>;
  suppliers: Array<SupplierProfit & { name: string }>;
  /** Piezas vendidas que no se pudieron ligar a una compra (datos de antes de las capas). */
  unattributedQty: number;
};
