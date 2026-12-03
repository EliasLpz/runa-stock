import "server-only";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { InventoryError } from "../model/errors";
import {
  CONDITION_LABELS,
  isStockLocation,
  WRITTEN_OFF_LOCATION_ID,
  type Condition,
  type ReceiveCondition,
} from "../model/schema";
import { LayerBook, queryLayerIds } from "./layers";
import { inventoryRefs, num, readMany, text, type Data, type InventoryRefs } from "./refs";
import { StockBook, type StockKey } from "./stock";
import { withLowStockCheck } from "./low-stock";
import { serverNow } from "@/shared/lib/server-clock";

/** Qué piezas se mueven: unidades serializadas por id o N piezas iguales de un producto. */
export type PieceTarget =
  | { kind: "units"; unitIds: string[] }
  | {
      kind: "quantity";
      productId: string;
      condition: Condition;
      locationId: string;
      qty: number;
    };

export type Actor = { actorUid: string; actorName: string | null };

export type MovementFields = {
  type:
    | "reclassify"
    | "repair_send"
    | "repair_return"
    | "write_off"
    | "transfer_send"
    | "transfer_receive"
    | "transfer_return"
    | "sale"
    | "sale_cancel";
  productId: string;
  unitIds: string[];
  qty: number;
  from: string;
  to: string;
  fromCondition: Condition | null;
  condition: Condition | null;
  reason?: string | null;
  repairId?: string | null;
  transferId?: string | null;
  saleId?: string | null;
};

/** Escribe un movimiento del libro (sin costos: lo lee toda la principal). Devuelve su id. */
export function writeMovement(
  transaction: Transaction,
  r: InventoryRefs,
  fields: MovementFields,
  actor: Actor,
  now: number,
): string {
  const ref = r.newMovement();
  transaction.set(ref, {
    ...fields,
    reason: fields.reason ?? null,
    repairId: fields.repairId ?? null,
    transferId: fields.transferId ?? null,
    saleId: fields.saleId ?? null,
    purchaseOrderId: null,
    lineId: null,
    actorUid: actor.actorUid,
    actorName: actor.actorName,
    at: now,
  });
  return ref.id;
}

/** Costo de lo que salió del inventario (merma, pérdida): sólo lo lee el admin de la principal. */
export function writeMovementCost(
  transaction: Transaction,
  r: InventoryRefs,
  movementId: string,
  fields: { type: string; productId: string; costCents: number; repairId?: string | null },
  now: number,
): void {
  transaction.set(r.movementCost(movementId), {
    ...fields,
    repairId: fields.repairId ?? null,
    at: now,
  });
}

export function productLabel(data: Data | null | undefined): string {
  return text(data?.name) ?? "Producto";
}

function pieces(qty: number): string {
  return `${qty} pieza${qty === 1 ? "" : "s"}`;
}

export const MAX_UNITS_PER_REQUEST = 100;

/** Unidades movibles: existen, siguen en inventario y no están con un técnico. */
export async function loadMovableUnits(
  transaction: Transaction,
  r: InventoryRefs,
  unitIds: string[],
): Promise<Array<{ id: string; data: Data }>> {
  if (unitIds.length === 0 || unitIds.length > MAX_UNITS_PER_REQUEST) {
    throw new InventoryError(400, "Elige entre 1 y 100 unidades");
  }
  const units = await readMany(transaction, unitIds, r.unit);
  return [...units].map(([id, data]) => {
    if (!data) throw new InventoryError(404, "Una de las unidades no existe");
    const serial = text(data.serial) ?? id;
    if (data.status !== "in_stock") {
      throw new InventoryError(409, `La serie ${serial} ya no está en inventario`);
    }
    if (!isStockLocation(String(data.locationId)) || data.condition === "in_repair") {
      throw new InventoryError(409, `La serie ${serial} está en reparación`);
    }
    return { id, data };
  });
}

export function unitKey(data: Data, condition?: Condition): StockKey {
  return {
    productId: String(data.productId),
    condition: condition ?? (data.condition as Condition),
    locationId: String(data.locationId),
  };
}

/** Agrupa unidades por producto, ubicación y condición: un movimiento por grupo. */
function groupUnits(units: Array<{ id: string; data: Data }>) {
  const groups = new Map<string, { key: StockKey; unitIds: string[] }>();
  for (const unit of units) {
    const key = unitKey(unit.data);
    const id = `${key.productId}|${key.locationId}|${key.condition}`;
    const group = groups.get(id) ?? { key, unitIds: [] };
    group.unitIds.push(unit.id);
    groups.set(id, group);
  }
  return [...groups.values()];
}

export function assertQuantityTarget(target: Extract<PieceTarget, { kind: "quantity" }>) {
  if (!isStockLocation(target.locationId)) {
    throw new InventoryError(
      409,
      "Esas piezas están en reparación: usa la pantalla de reparaciones",
    );
  }
  if (target.condition === "in_repair") {
    throw new InventoryError(409, "Las piezas en reparación vuelven desde su reparación");
  }
  if (!Number.isInteger(target.qty) || target.qty < 1 || target.qty > 10_000) {
    throw new InventoryError(400, "Cantidad inválida");
  }
}

export async function loadQuantityProduct(
  transaction: Transaction,
  r: InventoryRefs,
  productId: string,
): Promise<Data> {
  const snapshot = await transaction.get(r.product(productId));
  const product = snapshot.data();
  if (!snapshot.exists || !product) throw new InventoryError(404, "El producto no existe");
  if (product.serialized === true) {
    throw new InventoryError(
      409,
      `“${productLabel(product)}” se rastrea por unidad: elige las series desde su ficha`,
    );
  }
  return product;
}

export function assertAvailable(stock: StockBook, key: StockKey, qty: number, product: Data) {
  const available = stock.qty(key);
  if (available < qty) {
    throw new InventoryError(
      409,
      `Sólo hay ${pieces(Math.max(0, available))} de “${productLabel(product)}” en ${CONDITION_LABELS[
        key.condition
      ].toLowerCase()} ahí`,
      { available },
    );
  }
}

export const MISSING_LAYER_WARNING =
  "Algunas piezas no tenían capa de costo (datos anteriores): se movieron sin costo.";

// ------------------------------------------------------------------------------ reclasificar

export type ReclassifyInput = Actor & {
  workspaceId: string;
  target: PieceTarget;
  toCondition: ReceiveCondition;
  reason: string | null;
};

/**
 * Reclasificar (D-5.2): cambia la condición de piezas con un movimiento `reclassify`, nunca con
 * una edición. Las piezas por cantidad parten su capa de costo hacia la nueva condición.
 */
export function reclassifyPieces(
  db: Firestore,
  input: ReclassifyInput,
): Promise<{ moved: number; warnings: string[] }> {
  // Fase 24: al terminar, revisa si algo cruzó su mínimo.
  return withLowStockCheck(db, input.workspaceId, (track) =>
    reclassifyPiecesTracked(db, input, track),
  );
}

async function reclassifyPiecesTracked(
  db: Firestore,
  input: ReclassifyInput,
  track: (stock: StockBook) => void,
): Promise<{ moved: number; warnings: string[] }> {
  const r = inventoryRefs(db, input.workspaceId);
  const { target, toCondition } = input;

  if (target.kind === "quantity") {
    assertQuantityTarget(target);
    if (target.condition === toCondition) {
      throw new InventoryError(409, "Esas piezas ya están en esa condición");
    }
    const layerIds = await queryLayerIds(r, "productId", target.productId);
    return db.runTransaction(async (transaction) => {
      const product = await loadQuantityProduct(transaction, r, target.productId);
      const from: StockKey = target;
      const to: StockKey = { ...target, condition: toCondition };
      const stock = await StockBook.load(transaction, r, [from, to]);
      assertAvailable(stock, from, target.qty, product);
      const book = await LayerBook.load(transaction, r, layerIds);
      const { portions, covered } = book.take(book.candidates(from), target.qty);
      const layerTarget = { condition: toCondition, locationId: target.locationId };
      await book.ensure(
        transaction,
        r,
        portions.map((portion) => book.destinationId(portion.layerId, layerTarget)),
      );

      const now = serverNow();
      book.move(portions, layerTarget, now);
      stock.move(from, to, target.qty);
      book.flush(transaction, r);
      stock.flush(transaction, r, now);
      track(stock);
      writeMovement(
        transaction,
        r,
        {
          type: "reclassify",
          productId: target.productId,
          unitIds: [],
          qty: target.qty,
          from: target.locationId,
          to: target.locationId,
          fromCondition: target.condition,
          condition: toCondition,
          reason: input.reason,
        },
        input,
        now,
      );
      return {
        moved: target.qty,
        warnings: covered < target.qty ? [MISSING_LAYER_WARNING] : [],
      };
    });
  }

  return db.runTransaction(async (transaction) => {
    const units = await loadMovableUnits(transaction, r, target.unitIds);
    for (const unit of units) {
      if (unit.data.condition === toCondition) {
        throw new InventoryError(
          409,
          `La serie ${String(unit.data.serial)} ya está en esa condición`,
        );
      }
    }
    const stock = await StockBook.load(
      transaction,
      r,
      units.flatMap((unit) => [unitKey(unit.data), unitKey(unit.data, toCondition)]),
    );

    const now = serverNow();
    for (const unit of units) {
      stock.move(unitKey(unit.data), unitKey(unit.data, toCondition), 1);
      transaction.update(r.unit(unit.id), { condition: toCondition, updatedAt: now });
    }
    stock.flush(transaction, r, now);
    track(stock);
    for (const group of groupUnits(units)) {
      writeMovement(
        transaction,
        r,
        {
          type: "reclassify",
          productId: group.key.productId,
          unitIds: group.unitIds,
          qty: group.unitIds.length,
          from: group.key.locationId,
          to: group.key.locationId,
          fromCondition: group.key.condition,
          condition: toCondition,
          reason: input.reason,
        },
        input,
        now,
      );
    }
    return { moved: units.length, warnings: [] };
  });
}

// ------------------------------------------------------------------------------ baja

export type WriteOffInput = Actor & {
  workspaceId: string;
  target: PieceTarget;
  reason: string;
};

/**
 * Baja definitiva (D-5.4): la pieza sale del inventario con su motivo y no se borra nada. La
 * unidad queda `written_off`; las piezas por cantidad consumen su capa como una venta. Lo que
 * costaban se guarda en `movementCosts` (sólo admin) para el reporte de merma.
 */
export function writeOffPieces(
  db: Firestore,
  input: WriteOffInput,
): Promise<{ removed: number; warnings: string[] }> {
  // Fase 24: al terminar, revisa si algo cruzó su mínimo.
  return withLowStockCheck(db, input.workspaceId, (track) =>
    writeOffPiecesTracked(db, input, track),
  );
}

async function writeOffPiecesTracked(
  db: Firestore,
  input: WriteOffInput,
  track: (stock: StockBook) => void,
): Promise<{ removed: number; warnings: string[] }> {
  const r = inventoryRefs(db, input.workspaceId);
  const { target } = input;

  if (target.kind === "quantity") {
    assertQuantityTarget(target);
    const layerIds = await queryLayerIds(r, "productId", target.productId);
    return db.runTransaction(async (transaction) => {
      const product = await loadQuantityProduct(transaction, r, target.productId);
      const stock = await StockBook.load(transaction, r, [target]);
      assertAvailable(stock, target, target.qty, product);
      const book = await LayerBook.load(transaction, r, layerIds);
      const { portions, covered } = book.take(book.candidates(target), target.qty);

      const now = serverNow();
      book.consume(portions, now);
      stock.add(target, -target.qty);
      book.flush(transaction, r);
      stock.flush(transaction, r, now);
      track(stock);
      const movementId = writeMovement(
        transaction,
        r,
        {
          type: "write_off",
          productId: target.productId,
          unitIds: [],
          qty: target.qty,
          from: target.locationId,
          to: WRITTEN_OFF_LOCATION_ID,
          fromCondition: target.condition,
          condition: target.condition,
          reason: input.reason,
        },
        input,
        now,
      );
      writeMovementCost(
        transaction,
        r,
        movementId,
        {
          type: "write_off",
          productId: target.productId,
          costCents: portions.reduce((sum, portion) => sum + portion.costCents, 0),
        },
        now,
      );
      return {
        removed: target.qty,
        warnings: covered < target.qty ? [MISSING_LAYER_WARNING] : [],
      };
    });
  }

  return db.runTransaction(async (transaction) => {
    const units = await loadMovableUnits(transaction, r, target.unitIds);
    const costs = await readMany(
      transaction,
      units.map((unit) => unit.id),
      r.unitCost,
    );
    const stock = await StockBook.load(
      transaction,
      r,
      units.map((unit) => unitKey(unit.data)),
    );

    const now = serverNow();
    const lossByUnit = new Map<string, number>();
    for (const unit of units) {
      const cost = costs.get(unit.id) ?? {};
      lossByUnit.set(unit.id, num(cost.costCents) + num(cost.repairCostsCents));
      stock.add(unitKey(unit.data), -1);
      transaction.update(r.unit(unit.id), {
        status: "written_off",
        locationId: WRITTEN_OFF_LOCATION_ID,
        lastLocationId: unit.data.locationId,
        writeOffReason: input.reason,
        writtenOffAt: now,
        updatedAt: now,
      });
      transaction.set(r.unitCost(unit.id), { writtenOffAt: now, updatedAt: now }, { merge: true });
    }
    stock.flush(transaction, r, now);
    track(stock);
    for (const group of groupUnits(units)) {
      const movementId = writeMovement(
        transaction,
        r,
        {
          type: "write_off",
          productId: group.key.productId,
          unitIds: group.unitIds,
          qty: group.unitIds.length,
          from: group.key.locationId,
          to: WRITTEN_OFF_LOCATION_ID,
          fromCondition: group.key.condition,
          condition: group.key.condition,
          reason: input.reason,
        },
        input,
        now,
      );
      writeMovementCost(
        transaction,
        r,
        movementId,
        {
          type: "write_off",
          productId: group.key.productId,
          costCents: group.unitIds.reduce((sum, id) => sum + (lossByUnit.get(id) ?? 0), 0),
        },
        now,
      );
    }
    return { removed: units.length, warnings: [] };
  });
}
