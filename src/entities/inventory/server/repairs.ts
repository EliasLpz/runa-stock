import "server-only";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { InventoryError } from "../model/errors";
import { formatRepairFolio } from "../model/repair";
import {
  repairLocationId,
  WRITTEN_OFF_LOCATION_ID,
  type Condition,
  type ReceiveCondition,
} from "../model/schema";
import { LayerBook, queryLayerIds, splitByQty, type LayerTarget } from "./layers";
import {
  assertAvailable,
  assertQuantityTarget,
  loadMovableUnits,
  loadQuantityProduct,
  MISSING_LAYER_WARNING,
  productLabel,
  unitKey,
  writeMovement,
  writeMovementCost,
  type Actor,
} from "./operations";
import { inventoryRefs, num, shortId, text, type Data, type InventoryRefs } from "./refs";
import { StockBook, type StockKey } from "./stock";
import { withLowStockCheck } from "./low-stock";
import { serverNow } from "@/shared/lib/server-clock";

/** Escribe la reparación y su espejo sin costo (operaciones la ve sin `costCents`). */
function writeRepair(transaction: Transaction, r: InventoryRefs, repairId: string, repair: Data) {
  transaction.set(r.repair(repairId), repair);
  const { costCents, ...view } = repair;
  transaction.set(r.repairView(repairId), { ...view, hasCost: typeof costCents === "number" });
}

export const LOST_IN_REPAIR_REASON = "Perdida en reparación";

// ------------------------------------------------------------------------------ enviar

export type SendToRepairInput = Actor & {
  workspaceId: string;
  supplierId: string;
  target:
    | { kind: "unit"; unitId: string }
    | { kind: "quantity"; productId: string; condition: Condition; qty: number };
  dueAt: number | null;
  notes: string | null;
};

/**
 * Manda piezas de la bodega principal a un técnico (D-5.3): pasan a `repair:{supplierId}` en
 * `in_repair`. Las piezas por cantidad se llevan su capa de costo a una capa propia de la
 * reparación, congelada para el prorrateo; por eso su lote debe estar prorrateado antes.
 */
export function sendToRepair(
  db: Firestore,
  input: SendToRepairInput,
): Promise<{ repairId: string; folio: string; warnings: string[] }> {
  // Fase 24: al terminar, revisa si algo cruzó su mínimo.
  return withLowStockCheck(db, input.workspaceId, (track) => sendToRepairTracked(db, input, track));
}

async function sendToRepairTracked(
  db: Firestore,
  input: SendToRepairInput,
  track: (stock: StockBook) => void,
): Promise<{ repairId: string; folio: string; warnings: string[] }> {
  const r = inventoryRefs(db, input.workspaceId);
  const repairId = shortId();
  const { target } = input;
  const layerIds =
    target.kind === "quantity" ? await queryLayerIds(r, "productId", target.productId) : [];

  return db.runTransaction(async (transaction) => {
    const supplierSnapshot = await transaction.get(r.supplier(input.supplierId));
    const supplier = supplierSnapshot.data();
    if (!supplierSnapshot.exists || !supplier || supplier.supplier !== true) {
      throw new InventoryError(404, "El técnico no existe");
    }
    if (supplier.archivedAt) {
      throw new InventoryError(409, `“${text(supplier.name) ?? "El técnico"}” está archivado`);
    }
    const counter = await transaction.get(r.repairCounter());
    const warnings: string[] = [];
    if (supplier.supplierType !== "repair") {
      warnings.push(`“${text(supplier.name) ?? "El proveedor"}” no está marcado como técnico.`);
    }
    const location = repairLocationId(input.supplierId);

    let productId: string;
    let product: Data;
    let fromCondition: Condition;
    let qty: number;
    let unit: { id: string; data: Data } | null = null;
    let stock: StockBook;
    let book: LayerBook | null = null;
    let portions: ReturnType<LayerBook["take"]>["portions"] = [];
    const layerTarget: LayerTarget = {
      condition: "in_repair",
      locationId: location,
      repairId,
      frozen: true,
    };

    if (target.kind === "unit") {
      [unit] = await loadMovableUnits(transaction, r, [target.unitId]);
      if (unit.data.locationId !== MAIN_LOCATION_ID) {
        throw new InventoryError(409, "Sólo se manda a reparar desde la bodega principal");
      }
      productId = String(unit.data.productId);
      product = (await transaction.get(r.product(productId))).data() ?? {};
      fromCondition = unit.data.condition as Condition;
      qty = 1;
      stock = await StockBook.load(transaction, r, [
        unitKey(unit.data),
        { productId, condition: "in_repair", locationId: location },
      ]);
    } else {
      const from = { ...target, locationId: MAIN_LOCATION_ID };
      assertQuantityTarget(from);
      productId = target.productId;
      product = await loadQuantityProduct(transaction, r, productId);
      fromCondition = target.condition;
      qty = target.qty;
      stock = await StockBook.load(transaction, r, [
        from,
        { productId, condition: "in_repair", locationId: location },
      ]);
      assertAvailable(stock, from, qty, product);
      book = await LayerBook.load(transaction, r, layerIds);
      const taken = book.take(book.candidates(from), qty);
      portions = taken.portions;
      if (portions.some((portion) => book?.isPending(portion.layerId))) {
        throw new InventoryError(
          409,
          "Prorratea primero el lote de donde salieron estas piezas: necesitan su costo antes de ir a reparación",
        );
      }
      if (taken.covered < qty) warnings.push(MISSING_LAYER_WARNING);
      await book.ensure(
        transaction,
        r,
        portions.map((portion) => book!.destinationId(portion.layerId, layerTarget)),
      );
    }

    // --- escrituras
    const now = serverNow();
    const sequence = num(counter.data()?.next) || 1;
    const folio = formatRepairFolio(sequence);
    transaction.set(r.repairCounter(), { next: sequence + 1 }, { merge: true });

    const repairStock: StockKey = { productId, condition: "in_repair", locationId: location };
    if (unit) {
      stock.move(unitKey(unit.data), repairStock, 1);
      transaction.update(r.unit(unit.id), {
        condition: "in_repair",
        locationId: location,
        repairId,
        updatedAt: now,
      });
    } else if (book) {
      stock.move(
        { productId, condition: fromCondition, locationId: MAIN_LOCATION_ID },
        repairStock,
        qty,
      );
      book.move(portions, layerTarget, now);
      book.flush(transaction, r);
    }
    stock.flush(transaction, r, now);
    track(stock);

    writeMovement(
      transaction,
      r,
      {
        type: "repair_send",
        productId,
        unitIds: unit ? [unit.id] : [],
        qty,
        from: MAIN_LOCATION_ID,
        to: location,
        fromCondition,
        condition: "in_repair",
        repairId,
      },
      input,
      now,
    );

    writeRepair(transaction, r, repairId, {
      folio,
      kind: unit ? "unit" : "quantity",
      unitId: unit?.id ?? null,
      serial: unit ? (text(unit.data.serial) ?? null) : null,
      productId,
      productName: productLabel(product),
      qty,
      supplierId: input.supplierId,
      supplierName: text(supplier.name) ?? "Técnico",
      fromCondition,
      status: "sent",
      resultCondition: null,
      costCents: null,
      sentAt: now,
      dueAt: input.dueAt,
      sentBy: input.actorUid,
      sentByName: input.actorName,
      returnedAt: null,
      returnedBy: null,
      returnedByName: null,
      notes: input.notes,
      returnNotes: null,
      updatedAt: now,
    });
    return { repairId, folio, warnings };
  });
}

// ------------------------------------------------------------------------------ regresar

export type ReturnFromRepairInput = Actor & {
  workspaceId: string;
  repairId: string;
  outcome: "back" | "lost";
  resultCondition: ReceiveCondition | null;
  /** Lo que cobró el técnico; `null` = aún no se sabe (lo captura el admin después). */
  costCents: number | null;
  notes: string | null;
};

/**
 * Cierra una reparación: la pieza vuelve a la principal con su condición resultante y el costo de
 * la reparación se suma al de la pieza, o se pierde y queda dada de baja.
 */
export async function returnFromRepair(
  db: Firestore,
  input: ReturnFromRepairInput,
): Promise<{ warnings: string[] }> {
  const r = inventoryRefs(db, input.workspaceId);
  const layerIds = await queryLayerIds(r, "repairId", input.repairId);
  if (input.outcome === "back" && !input.resultCondition) {
    throw new InventoryError(400, "Elige en qué condición regresó");
  }

  return db.runTransaction(async (transaction) => {
    const repairSnapshot = await transaction.get(r.repair(input.repairId));
    const repair = repairSnapshot.data();
    if (!repairSnapshot.exists || !repair) throw new InventoryError(404, "La reparación no existe");
    if (repair.status !== "sent") throw new InventoryError(409, "Esta reparación ya se cerró");

    const productId = String(repair.productId);
    const location = repairLocationId(String(repair.supplierId));
    const qty = num(repair.qty);
    const back = input.outcome === "back";
    const resultCondition: Condition = back ? (input.resultCondition as Condition) : "in_repair";
    const repairCost = input.costCents ?? 0;
    const from: StockKey = { productId, condition: "in_repair", locationId: location };
    const to: StockKey = { productId, condition: resultCondition, locationId: MAIN_LOCATION_ID };
    const warnings: string[] = [];

    let unit: Data | null = null;
    let unitCost: Data = {};
    let book: LayerBook | null = null;
    let portions: ReturnType<LayerBook["take"]>["portions"] = [];
    const layerTarget: LayerTarget = {
      condition: resultCondition,
      locationId: MAIN_LOCATION_ID,
      frozen: true,
    };

    if (repair.kind === "unit") {
      const unitId = String(repair.unitId);
      unit = (await transaction.get(r.unit(unitId))).data() ?? null;
      if (!unit || unit.status !== "in_stock" || unit.locationId !== location) {
        throw new InventoryError(409, "La unidad ya no está con el técnico");
      }
      unitCost = (await transaction.get(r.unitCost(unitId))).data() ?? {};
    } else {
      book = await LayerBook.load(transaction, r, layerIds);
      const taken = book.take(book.candidates({ ...from, repairId: input.repairId }), qty);
      portions = taken.portions;
      if (taken.covered < qty) warnings.push(MISSING_LAYER_WARNING);
      if (back) {
        await book.ensure(
          transaction,
          r,
          portions.map((portion) => book!.destinationId(portion.layerId, layerTarget)),
        );
      }
    }
    const stock = await StockBook.load(transaction, r, back ? [from, to] : [from]);

    // --- escrituras
    const now = serverNow();
    let lossCents = 0;
    if (unit) {
      const unitId = String(repair.unitId);
      const repairCostsCents = num(unitCost.repairCostsCents) + repairCost;
      if (back) {
        transaction.update(r.unit(unitId), {
          condition: resultCondition,
          locationId: MAIN_LOCATION_ID,
          repairId: null,
          updatedAt: now,
        });
        stock.move(from, to, 1);
      } else {
        transaction.update(r.unit(unitId), {
          status: "written_off",
          locationId: WRITTEN_OFF_LOCATION_ID,
          lastLocationId: location,
          repairId: null,
          writeOffReason: LOST_IN_REPAIR_REASON,
          writtenOffAt: now,
          updatedAt: now,
        });
        stock.add(from, -1);
        lossCents = num(unitCost.costCents) + repairCostsCents;
      }
      transaction.set(
        r.unitCost(unitId),
        { repairCostsCents, ...(back ? {} : { writtenOffAt: now }), updatedAt: now },
        { merge: true },
      );
    } else if (book) {
      if (back) {
        book.move(
          portions,
          layerTarget,
          now,
          splitByQty(
            repairCost,
            portions.map((portion) => portion.qty),
          ),
        );
        stock.move(from, to, qty);
      } else {
        book.consume(portions, now);
        stock.add(from, -qty);
        lossCents = portions.reduce((sum, portion) => sum + portion.costCents, 0) + repairCost;
      }
      book.flush(transaction, r);
    }
    stock.flush(transaction, r, now);

    const movementId = writeMovement(
      transaction,
      r,
      {
        type: "repair_return",
        productId,
        unitIds: repair.kind === "unit" ? [String(repair.unitId)] : [],
        qty,
        from: location,
        to: back ? MAIN_LOCATION_ID : WRITTEN_OFF_LOCATION_ID,
        fromCondition: "in_repair",
        condition: back ? resultCondition : "in_repair",
        reason: back ? null : LOST_IN_REPAIR_REASON,
        repairId: input.repairId,
      },
      input,
      now,
    );
    if (!back) {
      writeMovementCost(
        transaction,
        r,
        movementId,
        { type: "repair_lost", productId, costCents: lossCents, repairId: input.repairId },
        now,
      );
    }

    writeRepair(transaction, r, input.repairId, {
      ...repair,
      status: input.outcome,
      resultCondition: back ? resultCondition : null,
      costCents: input.costCents,
      returnedAt: now,
      returnedBy: input.actorUid,
      returnedByName: input.actorName,
      returnNotes: input.notes,
      updatedAt: now,
    });
    return { warnings };
  });
}

// ------------------------------------------------------------------------------ costo después

/**
 * Captura o corrige lo que cobró el técnico de una reparación ya cerrada (sólo admin). La
 * diferencia se suma a la pieza: a la unidad, o repartida entre las piezas que siguen en
 * inventario de esa reparación. Lo que ya se vendió conserva su costo.
 */
export async function setRepairCost(
  db: Firestore,
  input: { workspaceId: string; repairId: string; costCents: number },
): Promise<{ warnings: string[] }> {
  const r = inventoryRefs(db, input.workspaceId);
  const layerIds = await queryLayerIds(r, "repairId", input.repairId);

  return db.runTransaction(async (transaction) => {
    const repairSnapshot = await transaction.get(r.repair(input.repairId));
    const repair = repairSnapshot.data();
    if (!repairSnapshot.exists || !repair) throw new InventoryError(404, "La reparación no existe");
    if (repair.status === "sent") {
      throw new InventoryError(409, "El costo se captura cuando la pieza regresa");
    }
    const delta = input.costCents - num(repair.costCents);
    const unitCost =
      repair.kind === "unit"
        ? ((await transaction.get(r.unitCost(String(repair.unitId)))).data() ?? {})
        : null;
    const book = repair.kind === "quantity" ? await LayerBook.load(transaction, r, layerIds) : null;

    const now = serverNow();
    const warnings: string[] = [];
    if (delta !== 0 && repair.status === "lost") {
      warnings.push("La pieza se perdió: el costo queda sólo en la reparación.");
    } else if (delta !== 0 && unitCost) {
      transaction.set(
        r.unitCost(String(repair.unitId)),
        { repairCostsCents: Math.max(0, num(unitCost.repairCostsCents) + delta), updatedAt: now },
        { merge: true },
      );
    } else if (delta !== 0 && book) {
      const applied = book.addCost(
        book.all().map((layer) => layer.id),
        delta,
        now,
      );
      book.flush(transaction, r);
      if (applied !== delta) {
        warnings.push(
          "Parte de las piezas ya salió del inventario: esa parte del costo queda sólo en la reparación.",
        );
      }
    }
    writeRepair(transaction, r, input.repairId, {
      ...repair,
      costCents: input.costCents,
      updatedAt: now,
    });
    return { warnings };
  });
}
