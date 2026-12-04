/**
 * Rentabilidad por compra, lote surtido y producto (Fase 10, §4.3 del plan). Puro: recibe hechos
 * ya normalizados (qué pieza de qué línea de compra se vendió y por cuánto, qué queda, qué se
 * recibió como merma, cuánto costaron las reparaciones) y devuelve los tres niveles. El servidor
 * arma los hechos desde las capas de costo, las series y las ventas.
 *
 * Todo en centavos enteros.
 */

/** Una línea de una orden de compra con lo que costó (piezas × costo o el total del lote). */
export type ProfitOrderLine = {
  lineId: string;
  kind: "item" | "bundle";
  label: string;
  productId: string | null;
  costCents: number;
};

export type ProfitOrder = {
  orderId: string;
  folio: string;
  supplierId: string | null;
  purchasedAt: number;
  /** Lo que se pagó por la orden (el total real; puede no cuadrar con las líneas). */
  paidCents: number;
  lines: ProfitOrderLine[];
};

/** Piezas de una línea de compra que ya dejaron dinero (D-10.1). */
export type SoldFact = {
  orderId: string;
  lineId: string;
  productId: string;
  qty: number;
  /** Lo que recibió la bodega: precio de venta en la principal, precio a punto en un punto. */
  revenueCents: number;
  /** Costo que esas piezas cargaban (capa o serie), para el margen por producto. */
  costCents: number;
};

/** Piezas que siguen en inventario (en cualquier ubicación), con su valor a precio preferente. */
export type RemainingFact = {
  orderId: string;
  lineId: string;
  productId: string;
  qty: number;
  /** `null` si el producto no tiene precio preferente (no se puede proyectar). Merma = 0. */
  projectedCents: number | null;
};

export type ReceivedFact = {
  orderId: string;
  lineId: string;
  qty: number;
  scrapQty: number;
};

export type RepairFact = { orderId: string; lineId: string; cents: number };

export type ProfitFacts = {
  sold: SoldFact[];
  remaining: RemainingFact[];
  received: ReceivedFact[];
  repairs: RepairFact[];
};

/** Lo común a una orden y a un lote. */
export type ProfitSummary = {
  paidCents: number;
  recoveredCents: number;
  repairsCents: number;
  /** Recuperado − pagado − reparaciones (D-10.3). Negativo = todavía no se recupera. */
  resultCents: number;
  /** Lo que falta para recuperar lo pagado y las reparaciones (nunca negativo). */
  toRecoverCents: number;
  soldQty: number;
  remainingQty: number;
  /** Valor a precio preferente de lo que queda. */
  projectedCents: number;
  /** Piezas que quedan sin precio preferente: la proyección se queda corta. */
  unpricedQty: number;
  /** Resultado si se vende lo que queda a precio preferente. */
  projectedResultCents: number;
  receivedQty: number;
  scrapQty: number;
  /** Merma sobre lo recibido, de 0 a 1. */
  scrapRate: number;
  /** Abierta mientras quede stock (D-10.2). */
  open: boolean;
};

export type BundleProfit = ProfitSummary & { lineId: string; label: string };

export type OrderProfit = ProfitSummary & {
  orderId: string;
  folio: string;
  supplierId: string | null;
  purchasedAt: number;
  bundles: BundleProfit[];
};

type Key = string;
const keyOf = (orderId: string, lineId: string): Key => `${orderId}\u0000${lineId}`;

function group<T extends { orderId: string; lineId: string }>(facts: T[]): Map<Key, T[]> {
  const map = new Map<Key, T[]>();
  for (const fact of facts) {
    const key = keyOf(fact.orderId, fact.lineId);
    map.set(key, [...(map.get(key) ?? []), fact]);
  }
  return map;
}

function sum<T>(items: T[], pick: (item: T) => number): number {
  return items.reduce((total, item) => total + pick(item), 0);
}

function summarize(
  paidCents: number,
  facts: {
    sold: SoldFact[];
    remaining: RemainingFact[];
    received: ReceivedFact[];
    repairs: RepairFact[];
  },
): ProfitSummary {
  const recoveredCents = sum(facts.sold, (fact) => fact.revenueCents);
  const repairsCents = sum(facts.repairs, (fact) => fact.cents);
  const resultCents = recoveredCents - paidCents - repairsCents;
  const remainingQty = sum(facts.remaining, (fact) => fact.qty);
  const projectedCents = sum(facts.remaining, (fact) => fact.projectedCents ?? 0);
  const unpricedQty = sum(
    facts.remaining.filter((fact) => fact.projectedCents === null),
    (fact) => fact.qty,
  );
  const receivedQty = sum(facts.received, (fact) => fact.qty);
  const scrapQty = sum(facts.received, (fact) => fact.scrapQty);
  return {
    paidCents,
    recoveredCents,
    repairsCents,
    resultCents,
    toRecoverCents: Math.max(0, -resultCents),
    soldQty: sum(facts.sold, (fact) => fact.qty),
    remainingQty,
    projectedCents,
    unpricedQty,
    projectedResultCents: resultCents + projectedCents,
    receivedQty,
    scrapQty,
    scrapRate: receivedQty > 0 ? scrapQty / receivedQty : 0,
    open: remainingQty > 0,
  };
}

/** Niveles 1 y 2: cada orden con sus lotes surtidos, de la más reciente a la más vieja. */
export function orderProfitability(orders: ProfitOrder[], facts: ProfitFacts): OrderProfit[] {
  const sold = group(facts.sold);
  const remaining = group(facts.remaining);
  const received = group(facts.received);
  const repairs = group(facts.repairs);
  const factsOf = (keys: Key[]) => ({
    sold: keys.flatMap((key) => sold.get(key) ?? []),
    remaining: keys.flatMap((key) => remaining.get(key) ?? []),
    received: keys.flatMap((key) => received.get(key) ?? []),
    repairs: keys.flatMap((key) => repairs.get(key) ?? []),
  });
  return orders
    .map((order) => {
      const keys = order.lines.map((line) => keyOf(order.orderId, line.lineId));
      return {
        orderId: order.orderId,
        folio: order.folio,
        supplierId: order.supplierId,
        purchasedAt: order.purchasedAt,
        ...summarize(order.paidCents, factsOf(keys)),
        bundles: order.lines
          .filter((line) => line.kind === "bundle")
          .map((line) => ({
            lineId: line.lineId,
            label: line.label,
            ...summarize(line.costCents, factsOf([keyOf(order.orderId, line.lineId)])),
          })),
      };
    })
    .sort((a, b) => b.purchasedAt - a.purchasedAt);
}

// ------------------------------------------------------------------------------ producto

export type ProductProfitInput = {
  productId: string;
  avgCostCents: number | null;
  directPriceCents: number | null;
};

export type ProductProfit = {
  productId: string;
  soldQty: number;
  revenueCents: number;
  costCents: number;
  marginCents: number;
  /** Margen sobre lo vendido, de -∞ a 1; `null` sin ventas. */
  marginRate: number | null;
  avgSaleCents: number | null;
  avgCostCents: number | null;
  directPriceCents: number | null;
  /** Margen del precio preferente sobre el costo promedio; `null` si falta alguno. */
  directMarginRate: number | null;
  /** "Sube precio": avisa, no cambia nada. */
  suggestion: string | null;
};

/** Margen mínimo antes de sugerir subir el precio. */
export const MIN_HEALTHY_MARGIN = 0.15;

/** Nivel 3: margen real de lo vendido contra el costo promedio (D-10.2). */
export function productProfitability(
  products: ProductProfitInput[],
  sold: SoldFact[],
): ProductProfit[] {
  const byProduct = new Map<string, SoldFact[]>();
  for (const fact of sold) {
    byProduct.set(fact.productId, [...(byProduct.get(fact.productId) ?? []), fact]);
  }
  return products
    .map((product) => {
      const facts = byProduct.get(product.productId) ?? [];
      const soldQty = sum(facts, (fact) => fact.qty);
      const revenueCents = sum(facts, (fact) => fact.revenueCents);
      const costCents = sum(facts, (fact) => fact.costCents);
      const marginCents = revenueCents - costCents;
      const marginRate = revenueCents > 0 ? marginCents / revenueCents : null;
      const avgSaleCents = soldQty > 0 ? Math.round(revenueCents / soldQty) : null;
      const directMarginRate =
        product.directPriceCents && product.avgCostCents !== null && product.directPriceCents > 0
          ? (product.directPriceCents - product.avgCostCents) / product.directPriceCents
          : null;
      let suggestion: string | null = null;
      if (marginRate !== null && marginRate < 0) {
        suggestion = "Se ha vendido por debajo del costo: sube el precio.";
      } else if (directMarginRate !== null && directMarginRate < 0) {
        suggestion = "El precio preferente está por debajo del costo promedio: sube el precio.";
      } else if (marginRate !== null && marginRate < MIN_HEALTHY_MARGIN) {
        suggestion = "Deja poco margen: considera subir el precio.";
      } else if (directMarginRate !== null && directMarginRate < MIN_HEALTHY_MARGIN) {
        suggestion = "El precio preferente deja poco sobre el costo promedio: considera subirlo.";
      }
      return {
        productId: product.productId,
        soldQty,
        revenueCents,
        costCents,
        marginCents,
        marginRate,
        avgSaleCents,
        avgCostCents: product.avgCostCents,
        directPriceCents: product.directPriceCents,
        directMarginRate,
        suggestion,
      };
    })
    .filter((product) => product.soldQty > 0 || product.suggestion !== null)
    .sort((a, b) => (a.marginRate ?? 1) - (b.marginRate ?? 1));
}

// ------------------------------------------------------------------------------ proveedores

export type SupplierProfit = {
  supplierId: string | null;
  orders: number;
  paidCents: number;
  recoveredCents: number;
  resultCents: number;
  projectedResultCents: number;
  /** Resultado proyectado sobre lo pagado (+ reparaciones). */
  returnRate: number | null;
  receivedQty: number;
  scrapQty: number;
  scrapRate: number;
};

/** Ranking de proveedores: de mejor a peor resultado proyectado sobre lo invertido. */
export function supplierRanking(orders: OrderProfit[]): SupplierProfit[] {
  const bySupplier = new Map<string | null, OrderProfit[]>();
  for (const order of orders) {
    bySupplier.set(order.supplierId, [...(bySupplier.get(order.supplierId) ?? []), order]);
  }
  return [...bySupplier.entries()]
    .map(([supplierId, list]) => {
      const paidCents = sum(list, (order) => order.paidCents);
      const invested = paidCents + sum(list, (order) => order.repairsCents);
      const receivedQty = sum(list, (order) => order.receivedQty);
      const scrapQty = sum(list, (order) => order.scrapQty);
      const projectedResultCents = sum(list, (order) => order.projectedResultCents);
      return {
        supplierId,
        orders: list.length,
        paidCents,
        recoveredCents: sum(list, (order) => order.recoveredCents),
        resultCents: sum(list, (order) => order.resultCents),
        projectedResultCents,
        returnRate: invested > 0 ? projectedResultCents / invested : null,
        receivedQty,
        scrapQty,
        scrapRate: receivedQty > 0 ? scrapQty / receivedQty : 0,
      };
    })
    .sort((a, b) => (b.returnRate ?? -Infinity) - (a.returnRate ?? -Infinity));
}

// ------------------------------------------------------------------------------ ingresos

/**
 * Lo que una pieza vendida le dejó a la bodega (D-10.1). En la principal, su precio menos su parte
 * del descuento de la venta; en un punto, el precio a punto de las asignaciones de las que salió
 * (promedio si salió de varias). Sin datos de asignación, cae al precio de referencia.
 */
export function revenuePerPiece(input: {
  atMain: boolean;
  unitPriceCents: number;
  refPriceCents: number | null;
  consumption: Array<{ qty: number; branchPriceCents: number }>;
  /** Descuento de la venta sobre su total bruto (0 a 1). */
  discountRate: number;
}): number {
  if (input.atMain) return Math.round(input.unitPriceCents * (1 - input.discountRate));
  const qty = sum(input.consumption, (entry) => entry.qty);
  if (qty > 0) {
    return Math.round(sum(input.consumption, (entry) => entry.qty * entry.branchPriceCents) / qty);
  }
  return input.refPriceCents ?? input.unitPriceCents;
}
