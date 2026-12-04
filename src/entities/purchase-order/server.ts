import "server-only";
import { randomUUID } from "node:crypto";
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import {
  normalizeSerial,
  stockDocId,
  type Condition,
  type ReceiveCondition,
} from "@/entities/inventory/model/schema";
import { InventoryError } from "@/entities/inventory/model/errors";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { allocateBundleCost, type AllocationPiece } from "@/shared/lib/allocate-cost";
import {
  formatFolio,
  lineCostCents,
  paidDifferenceCents,
  type LineInput,
  type PurchaseOrderInput,
  type ClassifiedCount,
  type CountedBy,
  type PendingCount,
  type PurchaseOrderLine,
} from "./model/schema";
import { serverNow } from "@/shared/lib/server-clock";

/** Punto de entrada **sólo de servidor** (FIX-2018). */
export { purchaseOrderInputSchema } from "./model/schema";

export { InventoryError };

type Data = Record<string, unknown>;

function workspace(db: Firestore, workspaceId: string) {
  return db.collection("workspaces").doc(workspaceId);
}

function refs(db: Firestore, workspaceId: string) {
  const root = workspace(db, workspaceId);
  return {
    order: (id: string) => root.collection("purchaseOrders").doc(id),
    view: (id: string) => root.collection("purchaseOrderViews").doc(id),
    counter: () => root.collection("counters").doc("purchaseOrders"),
    product: (id: string) => root.collection("products").doc(id),
    productCost: (id: string) => root.collection("productCosts").doc(id),
    stock: (id: string) => root.collection("stock").doc(id),
    unit: (id: string) => root.collection("units").doc(id),
    newUnit: () => root.collection("units").doc(randomUUID().replace(/-/g, "").slice(0, 20)),
    unitCost: (id: string) => root.collection("unitCosts").doc(id),
    serial: (serial: string) => root.collection("serialIndex").doc(serial),
    layer: (id: string) => root.collection("stockCostLayers").doc(id),
    newMovement: () =>
      root.collection("stockMovements").doc(randomUUID().replace(/-/g, "").slice(0, 20)),
    units: () => root.collection("units"),
    layers: () => root.collection("stockCostLayers"),
  };
}

function asLines(value: unknown): PurchaseOrderLine[] {
  return Array.isArray(value) ? (value as PurchaseOrderLine[]) : [];
}

/** Espejo sin costos para operaciones de la principal. */
export function toOrderView(order: Data): Data {
  const { totalPaidCents: _paid, ...rest } = order;
  void _paid;
  return {
    ...rest,
    lines: asLines(order.lines).map((line) => {
      const { unitCostCents: _unit, bundleTotalCents: _bundle, ...visible } = line;
      void _unit;
      void _bundle;
      return visible;
    }),
  };
}

function writeOrder(
  transaction: Transaction,
  orderRef: DocumentReference,
  viewRef: DocumentReference,
  order: Data,
) {
  transaction.set(orderRef, order, { merge: true });
  transaction.set(viewRef, toOrderView(order), { merge: true });
}

function newLineId(): string {
  return `l${randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

function productName(data: Data | undefined): string {
  return typeof data?.name === "string" ? data.name : "Producto";
}

/** Lee los productos de las líneas `item` y valida que existan y no estén archivados. */
async function loadItemProducts(
  transaction: Transaction,
  r: ReturnType<typeof refs>,
  lines: LineInput[],
): Promise<Record<string, Data>> {
  const ids = [...new Set(lines.flatMap((line) => (line.kind === "item" ? [line.productId] : [])))];
  const products: Record<string, Data> = {};
  for (const id of ids) {
    const snapshot = await transaction.get(r.product(id));
    const data = snapshot.data();
    if (!snapshot.exists || !data)
      throw new InventoryError(404, "Un producto de la orden no existe");
    if (data.archivedAt) {
      throw new InventoryError(409, `“${productName(data)}” está archivado`);
    }
    products[id] = data;
  }
  return products;
}

function buildLine(
  input: LineInput,
  products: Record<string, Data>,
  previous: PurchaseOrderLine | undefined,
): PurchaseOrderLine {
  if (input.kind === "item") {
    // Lo contado sigue a la línea: si se corrige el producto (sólo sin piezas clasificadas), lo
    // contado pasa al producto nuevo.
    const counted = pendingTotal(previous?.pending);
    return {
      lineId: previous?.lineId ?? newLineId(),
      kind: "item",
      label: input.label || productName(products[input.productId]),
      productId: input.productId,
      qty: input.qty,
      unitCostCents: input.unitCostCents,
      bundleTotalCents: null,
      receivedQty: previous?.receivedQty ?? 0,
      allocation: null,
      allocatedAt: null,
      pending: counted > 0 ? [{ productId: input.productId, qty: counted }] : [],
      classified: previous?.classified ?? [],
      // Quién contó también sigue a la línea, ya con el producto nuevo.
      countedBy: (previous?.countedBy ?? []).reduce<CountedBy[]>(
        (list, entry) => addCountedBy(list, { ...entry, productId: input.productId }, entry.qty),
        [],
      ),
    };
  }
  const totalChanged =
    previous !== undefined && previous.bundleTotalCents !== input.bundleTotalCents;
  return {
    lineId: previous?.lineId ?? newLineId(),
    kind: "bundle",
    label: input.label,
    productId: null,
    qty: null,
    unitCostCents: null,
    bundleTotalCents: input.bundleTotalCents,
    receivedQty: previous?.receivedQty ?? 0,
    // Cambiar el total de un lote ya prorrateado lo reabre: hay que volver a prorratear.
    allocation: totalChanged ? "open" : (previous?.allocation ?? "open"),
    allocatedAt: previous?.allocatedAt ?? null,
    pending: previous?.pending ?? [],
    classified: previous?.classified ?? [],
    countedBy: previous?.countedBy ?? [],
  };
}

/** Suma (o resta) a lo que contó una persona de un producto; un neto en cero desaparece. */
function addCountedBy(
  list: CountedBy[],
  who: { productId: string; uid: string; name: string | null },
  delta: number,
): CountedBy[] {
  if (delta === 0) return list;
  const match = (entry: CountedBy) => entry.productId === who.productId && entry.uid === who.uid;
  const next = list.some(match)
    ? list.map((entry) =>
        match(entry) ? { ...entry, name: who.name ?? entry.name, qty: entry.qty + delta } : entry,
      )
    : [...list, { productId: who.productId, uid: who.uid, name: who.name, qty: delta }];
  return next.filter((entry) => entry.qty !== 0);
}

function pendingTotal(pending: PendingCount[] | undefined): number {
  return (pending ?? []).reduce((sum, entry) => sum + entry.qty, 0);
}

function orderWarnings(order: { totalPaidCents: number; lines: PurchaseOrderLine[] }): string[] {
  const difference = paidDifferenceCents(order);
  return difference === 0
    ? []
    : [
        `Lo pagado no cuadra con la suma de las líneas (diferencia de ${(difference / 100).toFixed(
          2,
        )}).`,
      ];
}

// ---------------------------------------------------------------------------------- órdenes

export async function createPurchaseOrder(
  db: Firestore,
  input: {
    workspaceId: string;
    order: PurchaseOrderInput;
    actorUid: string;
    /** `entry`: la armó una entrada de inventario directa (Ajustes 2), no una compra capturada. */
    origin?: "entry";
  },
): Promise<{ orderId: string; folio: string; warnings: string[] }> {
  const r = refs(db, input.workspaceId);
  const orderRef = r.order(randomUUID().replace(/-/g, "").slice(0, 20));
  return db.runTransaction(async (transaction) => {
    const counter = await transaction.get(r.counter());
    const products = await loadItemProducts(transaction, r, input.order.lines);
    const sequence = Number(counter.data()?.next ?? 1);
    const folio = formatFolio(sequence);
    const lines = input.order.lines.map((line) => buildLine(line, products, undefined));
    const now = serverNow();
    const order = {
      folio,
      supplierId: input.order.supplierId,
      purchasedAt: input.order.purchasedAt,
      totalPaidCents: input.order.totalPaidCents,
      status: "draft",
      notes: input.order.notes || null,
      photos: input.order.photos,
      lines,
      createdAt: now,
      createdBy: input.actorUid,
      updatedAt: null,
      closedAt: null,
      ...(input.origin ? { origin: input.origin } : {}),
    };
    transaction.set(r.counter(), { next: sequence + 1 }, { merge: true });
    writeOrder(transaction, orderRef, r.view(orderRef.id), order);
    return { orderId: orderRef.id, folio, warnings: orderWarnings(order) };
  });
}

export async function updatePurchaseOrder(
  db: Firestore,
  input: { workspaceId: string; orderId: string; order: PurchaseOrderInput },
): Promise<{ warnings: string[] }> {
  const r = refs(db, input.workspaceId);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(r.order(input.orderId));
    const current = snapshot.data();
    if (!snapshot.exists || !current) throw new InventoryError(404, "La orden no existe");
    if (current.status === "closed") throw new InventoryError(409, "La orden ya está cerrada");

    const previous = new Map(asLines(current.lines).map((line) => [line.lineId, line]));
    const products = await loadItemProducts(transaction, r, input.order.lines);
    const kept = new Set<string>();
    const lines = input.order.lines.map((line) => {
      const before = line.lineId ? previous.get(line.lineId) : undefined;
      if (before && before.receivedQty > 0) {
        const productChanged = line.kind === "item" && line.productId !== before.productId;
        if (line.kind !== before.kind || productChanged) {
          throw new InventoryError(
            409,
            `“${before.label}” ya tiene piezas recibidas: no se puede cambiar su tipo ni producto`,
          );
        }
      }
      if (before) kept.add(before.lineId);
      return buildLine(line, products, before);
    });
    for (const line of previous.values()) {
      if (!kept.has(line.lineId) && line.receivedQty > 0) {
        throw new InventoryError(
          409,
          `“${line.label}” ya tiene piezas recibidas: no se puede quitar`,
        );
      }
    }

    const order = {
      ...current,
      supplierId: input.order.supplierId,
      purchasedAt: input.order.purchasedAt,
      totalPaidCents: input.order.totalPaidCents,
      notes: input.order.notes || null,
      photos: input.order.photos,
      lines,
      updatedAt: serverNow(),
    };
    writeOrder(transaction, r.order(input.orderId), r.view(input.orderId), order);
    return { warnings: orderWarnings(order) };
  });
}

/**
 * Confirma o corrige el costo por pieza de una línea al recibir (sin abrir toda la orden). Aplica a
 * lo que se clasifique desde ahora: lo ya clasificado conserva su costo, igual que al editar la
 * orden.
 */
export async function setLineUnitCost(
  db: Firestore,
  input: { workspaceId: string; orderId: string; lineId: string; unitCostCents: number },
): Promise<{ classified: number }> {
  const r = refs(db, input.workspaceId);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(r.order(input.orderId));
    const current = snapshot.data();
    if (!snapshot.exists || !current) throw new InventoryError(404, "La orden no existe");
    if (current.status === "closed") throw new InventoryError(409, "La orden ya está cerrada");
    const lines = asLines(current.lines);
    const index = lines.findIndex((line) => line.lineId === input.lineId);
    const line = lines[index];
    if (!line) throw new InventoryError(404, "La línea no existe");
    if (line.kind !== "item") {
      throw new InventoryError(409, "Un lote surtido lleva su total, no costo por pieza");
    }
    const next = lines.map((item, position) =>
      position === index ? { ...item, unitCostCents: input.unitCostCents } : item,
    );
    writeOrder(transaction, r.order(input.orderId), r.view(input.orderId), {
      ...current,
      lines: next,
      updatedAt: serverNow(),
    });
    return { classified: line.receivedQty };
  });
}

// ---------------------------------------------------------------------------------- recepción

export type ReceiveInput = {
  workspaceId: string;
  orderId: string;
  lineId: string;
  /** Obligatorio en `bundle`; en `item` debe coincidir con el de la línea (o ir vacío). */
  productId: string | null;
  condition: ReceiveCondition;
  qty: number;
  serial: string | null;
  actorUid: string;
  actorName: string | null;
};

export type ReceiveResult = {
  unitId: string | null;
  receivedQty: number;
  lineQty: number | null;
  warnings: string[];
};

/** Una pieza (o un grupo de piezas iguales) que entra al inventario desde una línea. */
type ReceivePiece = { condition: ReceiveCondition; qty: number; serial: string | null };

type OrderContext = {
  order: Data;
  lines: PurchaseOrderLine[];
  lineIndex: number;
  line: PurchaseOrderLine;
  productId: string;
  product: Data;
};

/** Lee la orden, la línea y el producto, y valida que la pieza pertenezca a esa línea. */
async function readOrderContext(
  transaction: Transaction,
  r: ReturnType<typeof refs>,
  input: { orderId: string; lineId: string; productId: string | null },
): Promise<OrderContext> {
  const orderSnapshot = await transaction.get(r.order(input.orderId));
  const order = orderSnapshot.data();
  if (!orderSnapshot.exists || !order) throw new InventoryError(404, "La orden no existe");
  if (order.status === "closed") throw new InventoryError(409, "La orden ya está cerrada");
  const lines = asLines(order.lines).map((line) => ({
    ...line,
    pending: line.pending ?? [],
    classified: line.classified ?? [],
    countedBy: line.countedBy ?? [],
  }));
  const lineIndex = lines.findIndex((line) => line.lineId === input.lineId);
  if (lineIndex < 0) throw new InventoryError(404, "La línea no existe");
  const line = lines[lineIndex];

  const productId = line.kind === "item" ? line.productId : input.productId;
  if (!productId) throw new InventoryError(400, "Escanea o elige el producto de la pieza");
  if (line.kind === "item" && input.productId && input.productId !== line.productId) {
    throw new InventoryError(409, `Esa pieza no es de la línea “${line.label}”`);
  }
  const productSnapshot = await transaction.get(r.product(productId));
  const product = productSnapshot.data();
  if (!productSnapshot.exists || !product) throw new InventoryError(404, "El producto no existe");
  if (product.archivedAt) {
    throw new InventoryError(409, `“${productName(product)}” está archivado`);
  }
  return { order, lines, lineIndex, line, productId, product };
}

function addCount<T extends { qty: number }>(
  list: T[],
  match: (entry: T) => boolean,
  make: () => T,
  delta: number,
): T[] {
  const found = list.some(match);
  const next = found
    ? list.map((entry) => (match(entry) ? { ...entry, qty: entry.qty + delta } : entry))
    : delta > 0
      ? [...list, { ...make(), qty: delta }]
      : list;
  return next.filter((entry) => entry.qty > 0);
}

/**
 * Mete piezas de una línea al inventario de la principal, en la transacción que se le pase:
 * movimiento `receive`, `stock`, `units`/`unitCosts` o la capa de costo, costo promedio y avance de
 * la línea. Una línea `item` conoce su costo desde ya; una `bundle` queda pendiente hasta
 * prorratear, y recibir en un lote ya prorrateado lo reabre (D-4.3). Con `fromPending`, las piezas
 * salen de lo contado ("por revisar") de la línea. Todas las lecturas van antes de escribir.
 */
async function receivePieces(
  transaction: Transaction,
  r: ReturnType<typeof refs>,
  context: OrderContext,
  input: {
    orderId: string;
    pieces: ReceivePiece[];
    fromPending: boolean;
    actorUid: string;
    actorName: string | null;
  },
): Promise<{ unitIds: string[]; received: number; warnings: string[] }> {
  const { order, lines, lineIndex, line, productId, product } = context;
  const serialized = product.serialized === true;
  const pieces: Array<ReceivePiece & { serial: string | null }> = [];
  for (const piece of input.pieces) {
    if (!Number.isInteger(piece.qty) || piece.qty < 1 || piece.qty > 10_000) {
      throw new InventoryError(400, "Cantidad inválida");
    }
    if (serialized) {
      const serial = normalizeSerial(piece.serial ?? "");
      if (!serial) {
        throw new InventoryError(
          400,
          "Este producto se rastrea por unidad: captura su número de serie",
        );
      }
      pieces.push({ condition: piece.condition, qty: 1, serial });
    } else {
      pieces.push({ ...piece, serial: null });
    }
  }
  if (pieces.length === 0) throw new InventoryError(400, "No hay piezas que meter");
  const serials = pieces.flatMap((piece) => (piece.serial ? [piece.serial] : []));
  if (new Set(serials).size !== serials.length) {
    throw new InventoryError(409, "Hay una serie repetida en lo que mandas");
  }
  const total = pieces.reduce((sum, piece) => sum + piece.qty, 0);
  if (input.fromPending) {
    const available = line.pending.find((entry) => entry.productId === productId)?.qty ?? 0;
    if (total > available) {
      throw new InventoryError(
        409,
        `Sólo hay ${available} por revisar de “${productName(product)}”: cuenta las que falten`,
      );
    }
  }

  // --- lecturas
  const conditions = [...new Set(pieces.map((piece) => piece.condition))];
  const stockRefs = Object.fromEntries(
    conditions.map((condition) => [
      condition,
      r.stock(stockDocId(productId, condition, MAIN_LOCATION_ID)),
    ]),
  ) as Record<string, DocumentReference>;
  const stockQty: Record<string, number> = {};
  for (const condition of conditions) {
    stockQty[condition] = Number((await transaction.get(stockRefs[condition])).data()?.qty ?? 0);
  }
  const layerId = (condition: Condition) =>
    `${input.orderId}__${line.lineId}__${productId}__${condition}`;
  const layers: Record<string, Data> = {};
  if (!serialized) {
    for (const condition of conditions) {
      layers[condition] = (await transaction.get(r.layer(layerId(condition)))).data() ?? {};
    }
  }
  for (const serial of serials) {
    const snapshot = await transaction.get(r.serial(serial));
    if (snapshot.exists) {
      throw new InventoryError(409, `La serie ${serial} ya está registrada en la bodega`, {
        unitId: snapshot.data()?.unitId,
      });
    }
  }
  const knownCost = line.kind === "item" ? (line.unitCostCents ?? 0) : null;
  const costedQty = pieces
    .filter((piece) => piece.condition !== "scrap")
    .reduce((sum, piece) => sum + piece.qty, 0);
  const costSnapshot =
    knownCost !== null && costedQty > 0 ? await transaction.get(r.productCost(productId)) : null;

  // --- escrituras
  const now = serverNow();
  const unitIds: string[] = [];
  const unitsByCondition: Record<string, string[]> = {};
  const qtyByCondition: Record<string, number> = {};
  for (const piece of pieces) {
    const condition: Condition = piece.condition;
    qtyByCondition[condition] = (qtyByCondition[condition] ?? 0) + piece.qty;
    if (piece.serial) {
      const unitRef = r.newUnit();
      unitIds.push(unitRef.id);
      (unitsByCondition[condition] ??= []).push(unitRef.id);
      transaction.set(unitRef, {
        productId,
        serial: piece.serial,
        condition,
        locationId: MAIN_LOCATION_ID,
        purchaseOrderId: input.orderId,
        lineId: line.lineId,
        status: "in_stock",
        receivedAt: now,
        receivedBy: input.actorUid,
      });
      transaction.set(r.unitCost(unitRef.id), {
        productId,
        purchaseOrderId: input.orderId,
        lineId: line.lineId,
        costCents: knownCost ?? 0,
        repairCostsCents: 0,
        pending: knownCost === null,
        costed: knownCost !== null && condition !== "scrap",
        updatedAt: now,
      });
      transaction.set(r.serial(piece.serial), { unitId: unitRef.id, productId, createdAt: now });
    }
  }
  for (const condition of conditions) {
    const qty = qtyByCondition[condition] ?? 0;
    if (!serialized) {
      const layer = layers[condition] ?? {};
      const addedCost = knownCost === null ? 0 : knownCost * qty;
      transaction.set(r.layer(layerId(condition)), {
        productId,
        purchaseOrderId: input.orderId,
        lineId: line.lineId,
        condition,
        locationId: MAIN_LOCATION_ID,
        repairId: null,
        frozen: false,
        createdAt: Number(layer.createdAt ?? 0) || now,
        qtyReceived: Number(layer.qtyReceived ?? 0) + qty,
        qtyRemaining: Number(layer.qtyRemaining ?? 0) + qty,
        totalCostCents: Number(layer.totalCostCents ?? 0) + addedCost,
        costRemainingCents: Number(layer.costRemainingCents ?? 0) + addedCost,
        pending: knownCost === null,
        costedQty:
          Number(layer.costedQty ?? 0) + (knownCost !== null && condition !== "scrap" ? qty : 0),
        updatedAt: now,
      });
    }
    transaction.set(stockRefs[condition], {
      productId,
      condition,
      locationId: MAIN_LOCATION_ID,
      qty: stockQty[condition] + qty,
      updatedAt: now,
    });
    transaction.set(r.newMovement(), {
      type: "receive",
      productId,
      unitIds: unitsByCondition[condition] ?? [],
      qty,
      from: order.supplierId ? `supplier:${String(order.supplierId)}` : "purchase",
      to: MAIN_LOCATION_ID,
      condition,
      purchaseOrderId: input.orderId,
      lineId: line.lineId,
      actorUid: input.actorUid,
      actorName: input.actorName,
      at: now,
    });
  }

  if (costSnapshot && knownCost !== null) {
    const cost = costSnapshot.data() ?? {};
    const nextQty = Number(cost.costedQty ?? 0) + costedQty;
    const nextTotal = Number(cost.costedTotalCents ?? 0) + knownCost * costedQty;
    transaction.set(r.productCost(productId), {
      avgCostCents: Math.round(nextTotal / nextQty),
      costedQty: nextQty,
      costedTotalCents: nextTotal,
      updatedAt: now,
    });
  }

  let classified = line.classified;
  for (const condition of conditions) {
    classified = addCount<ClassifiedCount>(
      classified,
      (entry) => entry.productId === productId && entry.condition === condition,
      () => ({ productId, condition, qty: 0 }),
      qtyByCondition[condition] ?? 0,
    );
  }
  const pending = input.fromPending
    ? addCount<PendingCount>(
        line.pending,
        (entry) => entry.productId === productId,
        () => ({ productId, qty: 0 }),
        -total,
      )
    : line.pending;
  const nextLines = lines.map((existing, index) =>
    index === lineIndex
      ? {
          ...existing,
          receivedQty: existing.receivedQty + total,
          allocation: existing.kind === "bundle" ? ("open" as const) : existing.allocation,
          pending,
          classified,
        }
      : existing,
  );
  writeOrder(transaction, r.order(input.orderId), r.view(input.orderId), {
    ...order,
    status: order.status === "draft" ? "receiving" : order.status,
    lines: nextLines,
    updatedAt: now,
  });

  if (product.hasStock !== true) {
    // Bloquea cambiar `serialized` desde el cliente (firestore.rules lo lee).
    transaction.update(r.product(productId), { hasStock: true });
  }

  const receivedQty = line.receivedQty + total;
  const warnings: string[] = [];
  if (line.kind === "item" && line.qty !== null && receivedQty > line.qty) {
    warnings.push(`Llevas ${receivedQty} de ${line.qty} piezas de “${line.label}”.`);
  }
  if (line.kind === "bundle" && line.allocation === "allocated") {
    warnings.push("El lote ya estaba prorrateado: vuelve a prorratearlo para repartir el costo.");
  }
  return { unitIds, received: total, warnings };
}

/**
 * Recibe una pieza serializada (con su serie, única por bodega) o N piezas iguales de un producto
 * por cantidad, directo al inventario (sin pasar por "por revisar"). Lo usan la entrada de prueba y
 * las integraciones; la pantalla de la orden cuenta y clasifica.
 */
export async function receiveIntoOrder(db: Firestore, input: ReceiveInput): Promise<ReceiveResult> {
  const r = refs(db, input.workspaceId);
  return db.runTransaction(async (transaction) => {
    const context = await readOrderContext(transaction, r, input);
    const result = await receivePieces(transaction, r, context, {
      orderId: input.orderId,
      pieces: [{ condition: input.condition, qty: input.qty, serial: input.serial }],
      fromPending: false,
      actorUid: input.actorUid,
      actorName: input.actorName,
    });
    return {
      unitId: result.unitIds[0] ?? null,
      receivedQty: context.line.receivedQty + result.received,
      lineQty: context.line.qty,
      warnings: result.warnings,
    };
  });
}

// ------------------------------------------------------------ contar y clasificar (Ajustes 4)

/**
 * Fija cuántas piezas de un producto se contaron en una línea ("por revisar"). No toca el
 * inventario, así que corregirlo no deja rastro que deshacer. Un lote surtido admite cualquier
 * producto (también los que se rastrean por unidad: la serie se pide al clasificar).
 */
export async function setPendingCount(
  db: Firestore,
  input: {
    workspaceId: string;
    orderId: string;
    lineId: string;
    productId: string;
    /** Total por revisar; o `delta` para sumar o restar (cada escaneo suma uno). */
    qty?: number;
    delta?: number;
    /** Quién cuenta (Ajustes 10): se le apunta lo que cambió de verdad. */
    actorUid?: string;
    actorName?: string | null;
  },
): Promise<{ pending: number }> {
  const value = input.delta ?? input.qty;
  if (value === undefined || !Number.isInteger(value) || Math.abs(value) > 100_000) {
    throw new InventoryError(400, "Cantidad inválida");
  }
  const r = refs(db, input.workspaceId);
  return db.runTransaction(async (transaction) => {
    const context = await readOrderContext(transaction, r, input);
    const { order, lines, lineIndex, line, productId } = context;
    const current = line.pending.find((entry) => entry.productId === productId)?.qty ?? 0;
    const qty = Math.max(0, input.delta !== undefined ? current + input.delta : value);
    const exists = line.pending.some((entry) => entry.productId === productId);
    const ordered = (
      exists
        ? line.pending.map((entry) => (entry.productId === productId ? { ...entry, qty } : entry))
        : [...line.pending, { productId, qty }]
    ).filter((entry) => entry.qty > 0);
    const countedBy = input.actorUid
      ? addCountedBy(
          line.countedBy,
          { productId, uid: input.actorUid, name: input.actorName ?? null },
          qty - current,
        )
      : line.countedBy;
    const now = serverNow();
    writeOrder(transaction, r.order(input.orderId), r.view(input.orderId), {
      ...order,
      status: order.status === "draft" ? "receiving" : order.status,
      lines: lines.map((existing, index) =>
        index === lineIndex ? { ...existing, pending: ordered, countedBy } : existing,
      ),
      updatedAt: now,
    });
    return { pending: qty };
  });
}

/**
 * Clasifica piezas contadas: salen de "por revisar" y entran al inventario con su condición (las
 * de por unidad, con su serie). Lo clasificado ya se vende aunque la orden siga abierta.
 */
export async function classifyPending(
  db: Firestore,
  input: {
    workspaceId: string;
    orderId: string;
    lineId: string;
    productId: string;
    groups: Array<{ condition: ReceiveCondition; qty: number }>;
    units: Array<{ condition: ReceiveCondition; serial: string }>;
    actorUid: string;
    actorName: string | null;
  },
): Promise<{ unitIds: string[]; classified: number; warnings: string[] }> {
  const r = refs(db, input.workspaceId);
  return db.runTransaction(async (transaction) => {
    const context = await readOrderContext(transaction, r, input);
    const serialized = context.product.serialized === true;
    if (serialized && input.groups.length > 0) {
      throw new InventoryError(400, "Este producto se rastrea por unidad: captura cada serie");
    }
    if (!serialized && input.units.length > 0) {
      throw new InventoryError(400, "Este producto no lleva serie: clasifícalo por cantidad");
    }
    const result = await receivePieces(transaction, r, context, {
      orderId: input.orderId,
      pieces: serialized
        ? input.units.map((unit) => ({ condition: unit.condition, qty: 1, serial: unit.serial }))
        : input.groups
            .filter((group) => group.qty > 0)
            .map((group) => ({ ...group, serial: null })),
      fromPending: true,
      actorUid: input.actorUid,
      actorName: input.actorName,
    });
    return { unitIds: result.unitIds, classified: result.received, warnings: result.warnings };
  });
}

/**
 * Regresa a "por revisar" piezas clasificadas por error, mientras la orden siga abierta y las
 * piezas sigan intactas en la principal (sin vender, asignar ni mover). Revierte stock, capa o
 * unidad, costo promedio y el avance de la línea, y deja un movimiento `receive_undo`.
 */
export async function unclassifyPieces(
  db: Firestore,
  input: {
    workspaceId: string;
    orderId: string;
    lineId: string;
    productId: string;
    condition: ReceiveCondition;
    qty: number;
    actorUid: string;
    actorName: string | null;
  },
): Promise<{ returned: number }> {
  if (!Number.isInteger(input.qty) || input.qty < 1 || input.qty > 10_000) {
    throw new InventoryError(400, "Cantidad inválida");
  }
  const r = refs(db, input.workspaceId);
  // Las unidades candidatas se buscan fuera de la transacción y se releen dentro.
  const unitQuery = await r
    .units()
    .where("purchaseOrderId", "==", input.orderId)
    .where("lineId", "==", input.lineId)
    .get();
  return db.runTransaction(async (transaction) => {
    const context = await readOrderContext(transaction, r, input);
    const { order, lines, lineIndex, line, productId, product } = context;
    const condition: Condition = input.condition;
    const classifiedQty =
      line.classified.find(
        (entry) => entry.productId === productId && entry.condition === condition,
      )?.qty ?? 0;
    if (input.qty > classifiedQty) {
      throw new InventoryError(409, `Sólo hay ${classifiedQty} clasificadas así`);
    }
    if (line.kind === "bundle" && line.allocation === "allocated") {
      throw new InventoryError(
        409,
        "El lote ya se prorrateó: corrige esa pieza desde el inventario (reclasificar o baja)",
      );
    }
    const serialized = product.serialized === true;
    const stockRef = r.stock(stockDocId(productId, condition, MAIN_LOCATION_ID));
    const stock = Number((await transaction.get(stockRef)).data()?.qty ?? 0);
    const knownCost = line.kind === "item" ? (line.unitCostCents ?? 0) : null;
    const counts = knownCost !== null && condition !== "scrap";
    const costSnapshot = counts ? await transaction.get(r.productCost(productId)) : null;

    const units: Array<{ id: string; serial: string }> = [];
    let layer: Data | null = null;
    const layerRef = r.layer(`${input.orderId}__${line.lineId}__${productId}__${condition}`);
    if (serialized) {
      for (const document of unitQuery.docs) {
        if (units.length >= input.qty) break;
        const snapshot = await transaction.get(r.unit(document.id));
        const data = snapshot.data();
        if (
          data &&
          data.productId === productId &&
          data.condition === condition &&
          data.status === "in_stock" &&
          data.locationId === MAIN_LOCATION_ID
        ) {
          units.push({ id: document.id, serial: String(data.serial ?? "") });
        }
      }
      if (units.length < input.qty) {
        throw new InventoryError(
          409,
          "Algunas de esas piezas ya se vendieron, asignaron o movieron: corrígelas desde el inventario",
        );
      }
    } else {
      layer = (await transaction.get(layerRef)).data() ?? null;
      const remaining = Number(layer?.qtyRemaining ?? 0);
      if (!layer || remaining < input.qty || Number(layer.qtyReceived ?? 0) < input.qty) {
        throw new InventoryError(
          409,
          "Algunas de esas piezas ya se vendieron, asignaron o movieron: corrígelas desde el inventario",
        );
      }
    }
    if (stock < input.qty) {
      throw new InventoryError(409, "No hay suficientes piezas así en la principal");
    }

    // --- escrituras
    const now = serverNow();
    for (const unit of units) {
      transaction.delete(r.unit(unit.id));
      transaction.delete(r.unitCost(unit.id));
      if (unit.serial) transaction.delete(r.serial(unit.serial));
    }
    if (layer) {
      const unitCostCents = knownCost ?? 0;
      const removedCost = knownCost === null ? 0 : unitCostCents * input.qty;
      const qtyReceived = Number(layer.qtyReceived ?? 0) - input.qty;
      if (qtyReceived <= 0) {
        transaction.delete(layerRef);
      } else {
        transaction.set(layerRef, {
          ...layer,
          qtyReceived,
          qtyRemaining: Number(layer.qtyRemaining ?? 0) - input.qty,
          totalCostCents: Math.max(0, Number(layer.totalCostCents ?? 0) - removedCost),
          costRemainingCents: Math.max(0, Number(layer.costRemainingCents ?? 0) - removedCost),
          costedQty: Math.max(0, Number(layer.costedQty ?? 0) - (counts ? input.qty : 0)),
          updatedAt: now,
        });
      }
    }
    transaction.set(stockRef, {
      productId,
      condition,
      locationId: MAIN_LOCATION_ID,
      qty: stock - input.qty,
      updatedAt: now,
    });
    if (costSnapshot && knownCost !== null) {
      const cost = costSnapshot.data() ?? {};
      const nextQty = Math.max(0, Number(cost.costedQty ?? 0) - input.qty);
      const nextTotal = Math.max(0, Number(cost.costedTotalCents ?? 0) - knownCost * input.qty);
      transaction.set(r.productCost(productId), {
        avgCostCents: nextQty > 0 ? Math.round(nextTotal / nextQty) : 0,
        costedQty: nextQty,
        costedTotalCents: nextTotal,
        updatedAt: now,
      });
    }
    transaction.set(r.newMovement(), {
      type: "receive_undo",
      productId,
      unitIds: units.map((unit) => unit.id),
      qty: input.qty,
      from: MAIN_LOCATION_ID,
      to: "purchase",
      condition,
      purchaseOrderId: input.orderId,
      lineId: line.lineId,
      actorUid: input.actorUid,
      actorName: input.actorName,
      at: now,
    });
    const nextLine = {
      ...line,
      receivedQty: Math.max(0, line.receivedQty - input.qty),
      allocation: line.kind === "bundle" ? ("open" as const) : line.allocation,
      classified: addCount<ClassifiedCount>(
        line.classified,
        (entry) => entry.productId === productId && entry.condition === condition,
        () => ({ productId, condition, qty: 0 }),
        -input.qty,
      ),
      pending: addCount<PendingCount>(
        line.pending,
        (entry) => entry.productId === productId,
        () => ({ productId, qty: 0 }),
        input.qty,
      ),
    };
    writeOrder(transaction, r.order(input.orderId), r.view(input.orderId), {
      ...order,
      lines: lines.map((existing, index) => (index === lineIndex ? nextLine : existing)),
      updatedAt: now,
    });
    return { returned: input.qty };
  });
}

// ---------------------------------------------------------------------------------- prorrateo

export type BundlePieceSummary = {
  productId: string;
  productName: string;
  condition: Condition;
  qty: number;
  /** Costo total del grupo; por pieza es `costCents / qty`. */
  costCents: number;
  serial: string | null;
};

export type CloseBundleResult = {
  pieces: BundlePieceSummary[];
  scrapPieces: number;
  missingPriceProducts: string[];
  frozenCents: number;
  unallocatedCents: number;
  reallocated: boolean;
};

/**
 * Prorratea un lote surtido (D-4.2) entre sus piezas no vendidas. Lo ya vendido conserva su
 * costo congelado y se descuenta del total (D-4.3). Ajusta el costo promedio de cada producto con
 * la diferencia y, si el lote ya se había prorrateado, deja un movimiento `cost_adjust`.
 */
export async function closeBundle(
  db: Firestore,
  input: {
    workspaceId: string;
    orderId: string;
    lineId: string;
    actorUid: string;
    actorName: string | null;
  },
): Promise<CloseBundleResult> {
  const r = refs(db, input.workspaceId);
  // Las consultas van fuera de la transacción (el Admin SDK las admite dentro, pero así cada
  // documento se relee en la transacción); un conteo distinto al de la línea aborta.
  const [unitQuery, layerQuery] = await Promise.all([
    r
      .units()
      .where("purchaseOrderId", "==", input.orderId)
      .where("lineId", "==", input.lineId)
      .get(),
    r
      .layers()
      .where("purchaseOrderId", "==", input.orderId)
      .where("lineId", "==", input.lineId)
      .get(),
  ]);

  return db.runTransaction(async (transaction) => {
    const orderSnapshot = await transaction.get(r.order(input.orderId));
    const order = orderSnapshot.data();
    if (!orderSnapshot.exists || !order) throw new InventoryError(404, "La orden no existe");
    if (order.status === "closed") throw new InventoryError(409, "La orden ya está cerrada");
    const lines = asLines(order.lines);
    const lineIndex = lines.findIndex((line) => line.lineId === input.lineId);
    const line = lines[lineIndex];
    if (!line) throw new InventoryError(404, "La línea no existe");
    if (line.kind !== "bundle") throw new InventoryError(409, "Sólo se prorratean lotes surtidos");
    const toReview = pendingTotal(line.pending);
    if (toReview > 0) {
      throw new InventoryError(
        409,
        `Quedan ${toReview} pieza(s) del lote por revisar: clasifícalas antes de prorratear`,
      );
    }

    const units: Array<{ id: string; data: Data; cost: Data }> = [];
    for (const document of unitQuery.docs) {
      const unit = await transaction.get(r.unit(document.id));
      const cost = await transaction.get(r.unitCost(document.id));
      if (unit.exists)
        units.push({ id: document.id, data: unit.data() ?? {}, cost: cost.data() ?? {} });
    }
    const layers: Array<{ id: string; data: Data }> = [];
    for (const document of layerQuery.docs) {
      const layer = await transaction.get(r.layer(document.id));
      if (layer.exists) layers.push({ id: document.id, data: layer.data() ?? {} });
    }
    const pieceCount =
      units.length + layers.reduce((sum, layer) => sum + Number(layer.data.qtyReceived ?? 0), 0);
    if (pieceCount !== line.receivedQty) {
      throw new InventoryError(409, "Se recibieron piezas mientras cerrabas: vuelve a intentarlo");
    }
    if (pieceCount === 0) throw new InventoryError(409, "El lote no tiene piezas recibidas");

    const productIds = [
      ...new Set([
        ...units.map((unit) => String(unit.data.productId)),
        ...layers.map((l) => String(l.data.productId)),
      ]),
    ];
    const products: Record<string, Data> = {};
    const productCosts: Record<string, Data> = {};
    for (const id of productIds) {
      products[id] = (await transaction.get(r.product(id))).data() ?? {};
      productCosts[id] = (await transaction.get(r.productCost(id))).data() ?? {};
    }
    const weightOf = (productId: string) => {
      const value = products[productId]?.publicPriceCents;
      return typeof value === "number" && value > 0 ? value : null;
    };

    // Fijo (D-4.3, D-5.5): lo vendido o dado de baja conserva su costo, igual que las capas que
    // pasaron por una reparación; se descuenta del total y no se vuelve a prorratear.
    const isFixedUnit = (data: Data) => data.status === "sold" || data.status === "written_off";
    let frozenCents = 0;
    const pieces: AllocationPiece[] = [];
    for (const unit of units) {
      if (isFixedUnit(unit.data)) {
        frozenCents += Number(unit.cost.costCents ?? 0);
        continue;
      }
      pieces.push({
        key: `u:${unit.id}`,
        qty: 1,
        weightCents: weightOf(String(unit.data.productId)),
        scrap: unit.data.condition === "scrap",
      });
    }
    for (const layer of layers) {
      if (layer.data.frozen === true) {
        // Lo que esa capa trae del lote (sin lo que costó repararla).
        frozenCents +=
          Number(layer.data.totalCostCents ?? 0) - Number(layer.data.extraCostCents ?? 0);
        continue;
      }
      frozenCents +=
        Number(layer.data.totalCostCents ?? 0) - Number(layer.data.costRemainingCents ?? 0);
      const remaining = Number(layer.data.qtyRemaining ?? 0);
      if (remaining <= 0) continue;
      pieces.push({
        key: `l:${layer.id}`,
        qty: remaining,
        weightCents: weightOf(String(layer.data.productId)),
        scrap: layer.data.condition === "scrap",
      });
    }

    const total = Math.max(0, (line.bundleTotalCents ?? 0) - frozenCents);
    const allocation = allocateBundleCost(total, pieces);
    const now = serverNow();
    const costDelta: Record<string, { cents: number; qty: number }> = {};
    const addDelta = (productId: string, cents: number, qty: number) => {
      const entry = (costDelta[productId] ??= { cents: 0, qty: 0 });
      entry.cents += cents;
      entry.qty += qty;
    };
    const summary: BundlePieceSummary[] = [];

    // El costo promedio (D-4.9) suma lo costeado que no es merma: cada pieza aporta su costo nuevo
    // y retira lo que aportaba antes (una pieza reclasificada a merma deja de aportar).
    for (const unit of units) {
      if (isFixedUnit(unit.data)) continue;
      const productId = String(unit.data.productId);
      const costCents = allocation.costs[`u:${unit.id}`] ?? 0;
      const scrap = unit.data.condition === "scrap";
      const wasCosted = unit.cost.costed === true;
      addDelta(
        productId,
        (scrap ? 0 : costCents) - (wasCosted ? Number(unit.cost.costCents ?? 0) : 0),
        (scrap ? 0 : 1) - (wasCosted ? 1 : 0),
      );
      transaction.set(
        r.unitCost(unit.id),
        { costCents, pending: false, costed: !scrap, updatedAt: now },
        { merge: true },
      );
      summary.push({
        productId,
        productName: productName(products[productId]),
        condition: unit.data.condition as Condition,
        qty: 1,
        costCents,
        serial: typeof unit.data.serial === "string" ? unit.data.serial : null,
      });
    }
    for (const layer of layers) {
      if (layer.data.frozen === true) continue;
      const productId = String(layer.data.productId);
      const remainingQty = Number(layer.data.qtyRemaining ?? 0);
      const qtyReceived = Number(layer.data.qtyReceived ?? 0);
      const oldTotal = Number(layer.data.totalCostCents ?? 0);
      const sold = oldTotal - Number(layer.data.costRemainingCents ?? 0);
      const allocated = remainingQty > 0 ? (allocation.costs[`l:${layer.id}`] ?? 0) : 0;
      const newTotal = sold + allocated;
      const scrap = layer.data.condition === "scrap";
      const costedQty = Number(layer.data.costedQty ?? 0);
      const wasCosted = costedQty > 0;
      addDelta(
        productId,
        (scrap ? 0 : newTotal) - (wasCosted ? oldTotal : 0),
        (scrap ? 0 : qtyReceived) - costedQty,
      );
      transaction.set(
        r.layer(layer.id),
        {
          totalCostCents: newTotal,
          costRemainingCents: allocated,
          pending: false,
          costedQty: scrap ? 0 : qtyReceived,
          updatedAt: now,
        },
        { merge: true },
      );
      if (remainingQty > 0) {
        summary.push({
          productId,
          productName: productName(products[productId]),
          condition: layer.data.condition as Condition,
          qty: remainingQty,
          costCents: allocated,
          serial: null,
        });
      }
    }

    for (const [productId, delta] of Object.entries(costDelta)) {
      if (delta.cents === 0 && delta.qty === 0) continue;
      const current = productCosts[productId] ?? {};
      const costedQty = Number(current.costedQty ?? 0) + delta.qty;
      const costedTotalCents = Number(current.costedTotalCents ?? 0) + delta.cents;
      transaction.set(r.productCost(productId), {
        avgCostCents: costedQty > 0 ? Math.round(costedTotalCents / costedQty) : null,
        costedQty,
        costedTotalCents,
        updatedAt: now,
      });
    }

    const reallocated = line.allocatedAt !== null;
    if (reallocated) {
      transaction.set(r.newMovement(), {
        type: "cost_adjust",
        productId: null,
        productIds,
        unitIds: units.map((unit) => unit.id),
        qty: 0,
        from: null,
        to: null,
        condition: null,
        purchaseOrderId: input.orderId,
        lineId: input.lineId,
        actorUid: input.actorUid,
        actorName: input.actorName,
        at: now,
      });
    }

    writeOrder(transaction, r.order(input.orderId), r.view(input.orderId), {
      ...order,
      lines: lines.map((existing, index) =>
        index === lineIndex ? { ...existing, allocation: "allocated", allocatedAt: now } : existing,
      ),
      updatedAt: now,
    });

    const missingPriceProducts = [
      ...new Set(
        allocation.missingPriceKeys.map((key) => {
          const unit = units.find((candidate) => `u:${candidate.id}` === key);
          const layer = layers.find((candidate) => `l:${candidate.id}` === key);
          return productName(products[String((unit ?? layer)?.data.productId)]);
        }),
      ),
    ];
    return {
      pieces: summary,
      scrapPieces: summary
        .filter((piece) => piece.condition === "scrap")
        .reduce((s, p) => s + p.qty, 0),
      missingPriceProducts,
      frozenCents,
      unallocatedCents: allocation.unallocatedCents,
      reallocated,
    };
  });
}

/** Cierra la orden: exige nada por revisar y todos los lotes prorrateados. El costo promedio ya se actualizó en cada
 * recepción y prorrateo, así que cerrar sólo congela la orden. */
export async function closePurchaseOrder(
  db: Firestore,
  input: { workspaceId: string; orderId: string },
): Promise<{ warnings: string[] }> {
  const r = refs(db, input.workspaceId);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(r.order(input.orderId));
    const order = snapshot.data();
    if (!snapshot.exists || !order) throw new InventoryError(404, "La orden no existe");
    if (order.status === "closed") throw new InventoryError(409, "La orden ya está cerrada");
    const lines = asLines(order.lines);
    const toReview = lines.reduce((sum, line) => sum + pendingTotal(line.pending), 0);
    if (toReview > 0) {
      throw new InventoryError(
        409,
        `Faltan ${toReview} pieza(s) por revisar: clasifícalas o quítalas del conteo antes de cerrar`,
      );
    }
    const pending = lines.filter(
      (line) => line.kind === "bundle" && line.allocation !== "allocated",
    );
    if (pending.length > 0) {
      throw new InventoryError(
        409,
        `Falta prorratear: ${pending.map((line) => `“${line.label}”`).join(", ")}`,
      );
    }
    const warnings = orderWarnings({
      totalPaidCents: Number(order.totalPaidCents ?? 0),
      lines,
    });
    const short = lines.filter(
      (line) => line.kind === "item" && line.qty !== null && line.receivedQty < line.qty,
    );
    if (short.length > 0) {
      warnings.push(
        `Se cerró con piezas sin recibir: ${short
          .map((line) => `“${line.label}” ${line.receivedQty}/${line.qty}`)
          .join(", ")}.`,
      );
    }
    const now = serverNow();
    writeOrder(transaction, r.order(input.orderId), r.view(input.orderId), {
      ...order,
      status: "closed",
      closedAt: now,
      updatedAt: now,
    });
    return { warnings };
  });
}

export { lineCostCents };

// ---------------------------------------------------------------------- entrada de inventario

export type EntryLine = {
  productId: string;
  condition: ReceiveCondition;
  /** Por cantidad. En un producto por unidad manda `serials` (la cantidad sale de ahí). */
  qty: number;
  serials: string[];
  /** Costo por pieza; `null` = no se sabe (cuenta como $0). */
  unitCostCents: number | null;
};

export const ENTRY_NOTE = "Entrada de inventario";

/**
 * Entrada de inventario directa (Ajustes 2): mercancía que ya está en la bodega, sin orden de
 * compra que capturar ni recibir. Por dentro es una orden "de una sola vez" (folio, costo y
 * movimientos como cualquier compra, así reportes y rentabilidad no distinguen), que nace, se
 * recibe completa en la principal y se cierra. Se valida todo antes de escribir nada: una serie
 * repetida a medio camino dejaría la entrada a la mitad.
 */
export async function createInventoryEntry(
  db: Firestore,
  input: {
    workspaceId: string;
    lines: EntryLine[];
    notes: string;
    actorUid: string;
    actorName: string | null;
  },
): Promise<{ orderId: string; folio: string; pieces: number; warnings: string[] }> {
  const r = refs(db, input.workspaceId);
  const seen = new Set<string>();
  const lines: Array<EntryLine & { serials: string[]; label: string }> = [];
  for (const line of input.lines) {
    const snapshot = await r.product(line.productId).get();
    const product = snapshot.data();
    if (!snapshot.exists || !product) throw new InventoryError(404, "Un producto no existe");
    if (product.archivedAt)
      throw new InventoryError(409, `“${productName(product)}” está archivado`);
    const serialized = product.serialized === true;
    const serials: string[] = [];
    if (serialized) {
      for (const raw of line.serials) {
        const serial = normalizeSerial(raw);
        if (!serial) throw new InventoryError(400, `Serie inválida: ${raw}`);
        if (seen.has(serial)) throw new InventoryError(409, `La serie ${serial} viene repetida`);
        seen.add(serial);
        serials.push(serial);
      }
      if (serials.length === 0) {
        throw new InventoryError(
          400,
          `“${productName(product)}” se rastrea por unidad: captura sus números de serie`,
        );
      }
    } else if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 10_000) {
      throw new InventoryError(400, `Cantidad inválida en “${productName(product)}”`);
    }
    lines.push({
      ...line,
      serials,
      qty: serialized ? serials.length : line.qty,
      label: productName(product),
    });
  }
  const taken = await Promise.all([...seen].map((serial) => r.serial(serial).get()));
  const repeated = taken.find((snapshot) => snapshot.exists);
  if (repeated) {
    throw new InventoryError(409, `La serie ${repeated.id} ya está registrada en la bodega`);
  }

  const totalCents = lines.reduce((sum, line) => sum + line.qty * (line.unitCostCents ?? 0), 0);
  const created = await createPurchaseOrder(db, {
    workspaceId: input.workspaceId,
    actorUid: input.actorUid,
    origin: "entry",
    order: {
      supplierId: null,
      purchasedAt: serverNow(),
      totalPaidCents: totalCents,
      notes: input.notes ? `${ENTRY_NOTE}. ${input.notes}` : ENTRY_NOTE,
      photos: [],
      lines: lines.map((line) => ({
        kind: "item" as const,
        label: line.label,
        productId: line.productId,
        qty: line.qty,
        unitCostCents: line.unitCostCents ?? 0,
      })),
    },
  });
  const order = (await r.order(created.orderId).get()).data();
  const orderLines = asLines(order?.lines);

  const warnings: string[] = [];
  for (const [index, line] of lines.entries()) {
    const lineId = orderLines[index]?.lineId;
    if (!lineId) throw new InventoryError(500, "No se pudo armar la entrada");
    const receive = (qty: number, serial: string | null) =>
      receiveIntoOrder(db, {
        workspaceId: input.workspaceId,
        orderId: created.orderId,
        lineId,
        productId: line.productId,
        condition: line.condition,
        qty,
        serial,
        actorUid: input.actorUid,
        actorName: input.actorName,
      });
    if (line.serials.length > 0) {
      for (const serial of line.serials) await receive(1, serial);
    } else {
      await receive(line.qty, null);
    }
  }
  await closePurchaseOrder(db, { workspaceId: input.workspaceId, orderId: created.orderId });
  const unknown = lines.filter((line) => line.unitCostCents === null);
  if (unknown.length > 0) {
    warnings.push(
      `Sin costo: ${unknown.map((line) => `“${line.label}”`).join(", ")}. Su ganancia saldrá completa hasta que lo corrijas.`,
    );
  }
  return {
    orderId: created.orderId,
    folio: created.folio,
    pieces: lines.reduce((sum, line) => sum + line.qty, 0),
    warnings,
  };
}
