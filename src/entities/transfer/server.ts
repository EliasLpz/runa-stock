import "server-only";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import {
  isStockLocation,
  transitLocationId,
  type Condition,
} from "@/entities/inventory/model/schema";
import {
  assertAvailable,
  inventoryRefs,
  InventoryError,
  LayerBook,
  MISSING_LAYER_WARNING,
  num,
  productLabel,
  queryLayerIds,
  readMany,
  shortId,
  StockBook,
  text,
  withLowStockCheck,
  writeMovement,
  type Actor,
  type Data,
  type InventoryRefs,
  type StockKey,
} from "@/entities/inventory/server";
import { postLedgerEntry } from "@/entities/ledger/server";
import { MAIN_LOCATION_ID } from "@/entities/location";
import {
  branchPriceDocId,
  formatTransferFolio,
  lineOpenUnitIds,
  lineOutstanding,
  transferTotalCents,
  type TransferInput,
  type TransferLine,
  type TransferStatus,
} from "./model/schema";
import { serverNow } from "@/shared/lib/server-clock";

/** Punto de entrada **sólo de servidor** de las asignaciones (FIX-2018). */
export { transferInputSchema } from "./model/schema";

function transferRefs(db: Firestore, workspaceId: string) {
  const root = db.collection("workspaces").doc(workspaceId);
  return {
    transfer: (id: string) => root.collection("transfers").doc(id),
    counter: () => root.collection("counters").doc("transfers"),
    branchPrice: (id: string) => root.collection("branchPrices").doc(id),
  };
}

function asLines(value: unknown): TransferLine[] {
  return Array.isArray(value) ? (value as TransferLine[]) : [];
}

function newLineId(index: number): string {
  return `t${index}${shortId().slice(0, 8)}`;
}

function pieces(qty: number) {
  return `${qty} pieza${qty === 1 ? "" : "s"}`;
}

/** Ubicación y estado de una asignación, para que la ruta decida quién puede tocarla. */
export async function loadTransferHeader(
  db: Firestore,
  workspaceId: string,
  transferId: string,
): Promise<{ toLocationId: string; status: TransferStatus } | null> {
  const snapshot = await transferRefs(db, workspaceId).transfer(transferId).get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) return null;
  return { toLocationId: String(data.toLocationId), status: data.status as TransferStatus };
}

/** Para las piezas por cantidad: capas de cada producto (consulta fuera de la transacción). */
async function layerIdsFor(r: InventoryRefs, productIds: string[]): Promise<string[]> {
  const ids = await Promise.all(
    [...new Set(productIds)].map((id) => queryLayerIds(r, "productId", id)),
  );
  return ids.flat();
}

type Move = {
  line: TransferLine;
  qty: number;
  unitIds: string[];
};

/**
 * Mueve las piezas de cada línea de `from` a `to` (stock, unidades y capas) y deja un movimiento
 * por línea. Se llama en la fase de escritura con todo ya leído: `book` debe tener las capas de
 * destino (`ensureLayerTargets`).
 */
function applyMoves(
  transaction: Transaction,
  r: InventoryRefs,
  input: {
    moves: Move[];
    from: string;
    to: string;
    stock: StockBook;
    book: LayerBook;
    unitFields: Data;
    movementType: "transfer_send" | "transfer_receive" | "transfer_return";
    transferId: string;
    reason?: string | null;
  },
  actor: Actor,
  now: number,
): string[] {
  const warnings: string[] = [];
  for (const move of input.moves) {
    const condition = move.line.condition as Condition;
    const from: StockKey = { productId: move.line.productId, condition, locationId: input.from };
    const to: StockKey = { ...from, locationId: input.to };
    input.stock.move(from, to, move.qty);
    for (const unitId of move.unitIds) {
      transaction.update(r.unit(unitId), {
        ...input.unitFields,
        locationId: input.to,
        updatedAt: now,
      });
    }
    if (move.unitIds.length === 0) {
      const { portions, covered } = input.book.take(input.book.candidates(from), move.qty);
      if (covered < move.qty) warnings.push(MISSING_LAYER_WARNING);
      input.book.move(portions, { condition, locationId: input.to }, now);
    }
    writeMovement(
      transaction,
      r,
      {
        type: input.movementType,
        productId: move.line.productId,
        unitIds: move.unitIds,
        qty: move.qty,
        from: input.from,
        to: input.to,
        fromCondition: condition,
        condition,
        reason: input.reason ?? null,
        transferId: input.transferId,
      },
      actor,
      now,
    );
  }
  input.book.flush(transaction, r);
  return [...new Set(warnings)];
}

/** Lee (en la fase de lectura) las capas destino de las piezas por cantidad que se van a mover. */
async function ensureLayerTargets(
  transaction: Transaction,
  r: InventoryRefs,
  book: LayerBook,
  moves: Move[],
  from: string,
  to: string,
) {
  const ids: string[] = [];
  for (const move of moves) {
    if (move.unitIds.length > 0) continue;
    const condition = move.line.condition as Condition;
    const key = { productId: move.line.productId, condition, locationId: from };
    // `take` no muta: sirve para saber qué capas se tocarán y leer sus destinos.
    for (const portion of book.take(book.candidates(key), move.qty).portions) {
      ids.push(book.destinationId(portion.layerId, { condition, locationId: to }));
    }
  }
  await book.ensure(transaction, r, ids);
}

function stockKeys(moves: Move[], from: string, to: string): StockKey[] {
  return moves.flatMap((move) => {
    const base = { productId: move.line.productId, condition: move.line.condition as Condition };
    return [
      { ...base, locationId: from },
      { ...base, locationId: to },
    ];
  });
}

// ------------------------------------------------------------------------------ crear / enviar

export type SaveTransferInput = Actor & {
  workspaceId: string;
  transferId: string | null;
  transfer: TransferInput;
  send: boolean;
};

/**
 * Crea o edita el borrador de una asignación y, con `send`, la envía: las piezas salen de la
 * principal a `transit:{id}`, el precio a punto queda congelado (D-6.1) y, en crédito o pago por
 * adelantado, nace el cargo en la cuenta del punto (D-6.7). Avisa (no bloquea) si un precio a
 * punto queda por debajo del costo.
 */
export function saveTransfer(
  db: Firestore,
  input: SaveTransferInput,
): Promise<{ transferId: string; folio: string; status: TransferStatus; warnings: string[] }> {
  // Fase 24: al terminar, revisa si algo cruzó su mínimo.
  return withLowStockCheck(db, input.workspaceId, (track) => saveTransferTracked(db, input, track));
}

async function saveTransferTracked(
  db: Firestore,
  input: SaveTransferInput,
  track: (stock: StockBook) => void,
): Promise<{ transferId: string; folio: string; status: TransferStatus; warnings: string[] }> {
  const r = inventoryRefs(db, input.workspaceId);
  const t = transferRefs(db, input.workspaceId);
  const transferId = input.transferId ?? shortId();
  const { transfer } = input;
  if (transfer.toLocationId === MAIN_LOCATION_ID || !isStockLocation(transfer.toLocationId)) {
    throw new InventoryError(400, "Elige un punto");
  }

  const seen = new Set<string>();
  for (const line of transfer.lines) {
    const key = `${line.productId}|${line.condition}`;
    if (line.unitIds.length === 0 && seen.has(key)) {
      throw new InventoryError(400, "Un producto en la misma condición va en una sola línea");
    }
    if (line.unitIds.length === 0) seen.add(key);
  }
  const allUnitIds = transfer.lines.flatMap((line) => line.unitIds);
  if (new Set(allUnitIds).size !== allUnitIds.length) {
    throw new InventoryError(400, "Una serie aparece en dos líneas");
  }
  const quantityProducts = transfer.lines
    .filter((line) => line.unitIds.length === 0)
    .map((line) => line.productId);
  const layerIds = input.send ? await layerIdsFor(r, quantityProducts) : [];

  return db.runTransaction(async (transaction) => {
    const existing = input.transferId ? await transaction.get(t.transfer(transferId)) : null;
    const current = existing?.data();
    if (input.transferId && (!existing?.exists || !current)) {
      throw new InventoryError(404, "La asignación no existe");
    }
    if (current && current.status !== "draft") {
      throw new InventoryError(409, "Esta asignación ya se envió: ya no se edita");
    }
    const counter = current ? null : await transaction.get(t.counter());
    const branchSnapshot = await transaction.get(r.branch(transfer.toLocationId));
    const branch = branchSnapshot.data();
    if (!branchSnapshot.exists || !branch) throw new InventoryError(404, "El punto no existe");
    if (branch.status !== "active") {
      throw new InventoryError(409, `“${text(branch.name) ?? "El punto"}” no está activo`);
    }

    // Solicitud que atiende (D-11.3): del mismo punto, de reposición y todavía sin surtir.
    const requestId = transfer.requestId ?? text(current?.requestId);
    const requestRef = requestId
      ? db
          .collection("workspaces")
          .doc(input.workspaceId)
          .collection("branchRequests")
          .doc(requestId)
      : null;
    if (requestRef) {
      const request = (await transaction.get(requestRef)).data();
      if (!request) throw new InventoryError(404, "La solicitud no existe");
      if (request.branchId !== transfer.toLocationId) {
        throw new InventoryError(400, "La solicitud es de otro punto");
      }
      if (request.type !== "restock") {
        throw new InventoryError(400, "Sólo una solicitud de reposición se surte con asignación");
      }
      if (request.status === "fulfilled" && request.transferId !== transferId) {
        throw new InventoryError(409, "Esa solicitud ya se surtió con otra asignación");
      }
      if (request.status === "declined") {
        throw new InventoryError(409, "Esa solicitud ya se marcó como que no se surte");
      }
    }

    const products = await readMany(
      transaction,
      transfer.lines.map((line) => line.productId),
      r.product,
    );
    const units = await readMany(transaction, allUnitIds, r.unit);
    const lines: TransferLine[] = transfer.lines.map((line, index) => {
      const product = products.get(line.productId);
      if (!product) throw new InventoryError(404, "Un producto de la asignación no existe");
      const serialized = product.serialized === true;
      if (serialized && line.unitIds.length !== line.qty) {
        throw new InventoryError(
          400,
          `Elige las ${pieces(line.qty)} (series) de “${productLabel(product)}”`,
        );
      }
      if (!serialized && line.unitIds.length > 0) {
        throw new InventoryError(400, `“${productLabel(product)}” no se maneja por serie`);
      }
      const serials = line.unitIds.map((unitId) => {
        const unit = units.get(unitId);
        if (!unit || unit.productId !== line.productId) {
          throw new InventoryError(404, "Una de las series no existe");
        }
        const serial = text(unit.serial) ?? unitId;
        if (
          unit.status !== "in_stock" ||
          unit.locationId !== MAIN_LOCATION_ID ||
          unit.condition !== line.condition
        ) {
          throw new InventoryError(
            409,
            `La serie ${serial} ya no está en la bodega principal en esa condición`,
          );
        }
        return serial;
      });
      return {
        lineId: newLineId(index),
        productId: line.productId,
        productName: productLabel(product),
        condition: line.condition,
        qty: line.qty,
        unitIds: line.unitIds,
        serials,
        branchPriceCents: line.branchPriceCents,
        returnedQty: 0,
        returnedUnitIds: [],
        soldQty: 0,
        soldUnitIds: [],
      };
    });

    const transit = transitLocationId(transferId);
    const moves: Move[] = lines.map((line) => ({ line, qty: line.qty, unitIds: line.unitIds }));
    let stock: StockBook | null = null;
    let book: LayerBook | null = null;
    const warnings: string[] = [];
    if (input.send) {
      stock = await StockBook.load(transaction, r, stockKeys(moves, MAIN_LOCATION_ID, transit));
      for (const line of lines) {
        if (line.unitIds.length > 0) continue;
        assertAvailable(
          stock,
          { productId: line.productId, condition: line.condition, locationId: MAIN_LOCATION_ID },
          line.qty,
          products.get(line.productId) ?? {},
        );
      }
      book = await LayerBook.load(transaction, r, layerIds);
      await ensureLayerTargets(transaction, r, book, moves, MAIN_LOCATION_ID, transit);

      // Avisa y no bloquea: precio a punto bajo el costo (sin decir el costo: ventas no lo ve).
      const avgCosts = await readMany(transaction, quantityProducts, r.productCost);
      const unitCosts = await readMany(transaction, allUnitIds, r.unitCost);
      for (const line of lines) {
        const below =
          line.unitIds.length > 0
            ? line.unitIds.some((id) => {
                const cost = unitCosts.get(id);
                return line.branchPriceCents < num(cost?.costCents) + num(cost?.repairCostsCents);
              })
            : line.branchPriceCents < num(avgCosts.get(line.productId)?.avgCostCents);
        if (below) warnings.push(`“${line.productName}” va a un precio por debajo de su costo.`);
      }
    }

    // --- escrituras
    const now = serverNow();
    const sequence = counter ? num(counter.data()?.next) || 1 : 0;
    const folio = current ? String(current.folio) : formatTransferFolio(sequence);
    if (counter) transaction.set(t.counter(), { next: sequence + 1 }, { merge: true });
    const totalCents = transferTotalCents(lines);
    const status: TransferStatus = input.send ? "sent" : "draft";
    const actorName = input.actorName;

    if (input.send && stock && book) {
      warnings.push(
        ...applyMoves(
          transaction,
          r,
          {
            moves,
            from: MAIN_LOCATION_ID,
            to: transit,
            stock,
            book,
            unitFields: { status: "assigned", transferId },
            movementType: "transfer_send",
            transferId,
          },
          input,
          now,
        ),
      );
      stock.flush(transaction, r, now);
      track(stock);
      for (const line of lines) {
        transaction.set(t.branchPrice(branchPriceDocId(transfer.toLocationId, line.productId)), {
          branchId: transfer.toLocationId,
          productId: line.productId,
          priceCents: line.branchPriceCents,
          transferId,
          at: now,
        });
      }
      if (transfer.paymentMode !== "consignment") {
        const ledger = {
          branchId: transfer.toLocationId,
          refId: transferId,
          actorUid: input.actorUid,
          actorName,
        };
        postLedgerEntry(
          db,
          transaction,
          input.workspaceId,
          { ...ledger, type: "charge", amountCents: totalCents, refType: "transfer", note: folio },
          now,
        );
        if (transfer.paymentMode === "prepaid") {
          postLedgerEntry(
            db,
            transaction,
            input.workspaceId,
            {
              ...ledger,
              type: "payment",
              amountCents: totalCents,
              refType: "transfer",
              note: `Pago por adelantado ${folio}`,
            },
            now,
          );
        }
      }
    }

    if (requestRef && input.send) {
      transaction.update(requestRef, {
        status: "fulfilled",
        transferId,
        updatedAt: now,
      });
    }

    transaction.set(t.transfer(transferId), {
      requestId: requestId ?? null,
      folio,
      toLocationId: transfer.toLocationId,
      toLocationName: text(branch.name) ?? "Punto",
      paymentMode: transfer.paymentMode,
      status,
      lines,
      totalCents,
      notes: transfer.notes,
      createdAt: num(current?.createdAt) || now,
      createdBy: text(current?.createdBy) ?? input.actorUid,
      createdByName: current ? (text(current.createdByName) ?? null) : actorName,
      sentAt: input.send ? now : null,
      sentBy: input.send ? input.actorUid : null,
      sentByName: input.send ? actorName : null,
      receivedAt: null,
      receivedBy: null,
      receivedByName: null,
      returns: [],
      updatedAt: now,
    });
    return { transferId, folio, status, warnings: [...new Set(warnings)] };
  });
}

/** Cancela un borrador (lo enviado se devuelve, no se cancela). */
export async function cancelTransfer(
  db: Firestore,
  input: { workspaceId: string; transferId: string },
): Promise<void> {
  const t = transferRefs(db, input.workspaceId);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(t.transfer(input.transferId));
    const data = snapshot.data();
    if (!snapshot.exists || !data) throw new InventoryError(404, "La asignación no existe");
    if (data.status !== "draft") {
      throw new InventoryError(409, "Sólo se cancela un borrador; lo enviado se devuelve");
    }
    transaction.update(t.transfer(input.transferId), {
      status: "cancelled",
      updatedAt: serverNow(),
    });
  });
}

// ------------------------------------------------------------------------------ recibir

/** El punto recibe lo que sigue en camino (D-6.3): de `transit:{id}` a su ubicación. */
export async function receiveTransfer(
  db: Firestore,
  input: Actor & { workspaceId: string; transferId: string },
): Promise<{ warnings: string[] }> {
  const r = inventoryRefs(db, input.workspaceId);
  const t = transferRefs(db, input.workspaceId);
  const first = await t.transfer(input.transferId).get();
  if (!first.exists) throw new InventoryError(404, "La asignación no existe");
  const layerIds = await layerIdsFor(
    r,
    asLines(first.data()?.lines)
      .filter((line) => line.unitIds.length === 0)
      .map((line) => line.productId),
  );

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(t.transfer(input.transferId));
    const transfer = snapshot.data();
    if (!snapshot.exists || !transfer) throw new InventoryError(404, "La asignación no existe");
    if (transfer.status !== "sent") {
      throw new InventoryError(409, "Esta asignación no está en camino");
    }
    const lines = asLines(transfer.lines);
    const transit = transitLocationId(input.transferId);
    const to = String(transfer.toLocationId);
    const moves: Move[] = lines
      .map((line) => {
        const unitIds = line.unitIds.filter((id) => !line.returnedUnitIds.includes(id));
        return {
          line,
          qty: line.unitIds.length > 0 ? unitIds.length : line.qty - line.returnedQty,
          unitIds,
        };
      })
      .filter((move) => move.qty > 0);
    const units = await readMany(
      transaction,
      moves.flatMap((move) => move.unitIds),
      r.unit,
    );
    for (const [id, unit] of units) {
      if (!unit || unit.locationId !== transit || unit.status !== "assigned") {
        throw new InventoryError(409, `La serie ${text(unit?.serial) ?? id} ya no está en camino`);
      }
    }
    const stock = await StockBook.load(transaction, r, stockKeys(moves, transit, to));
    const book = await LayerBook.load(transaction, r, layerIds);
    await ensureLayerTargets(transaction, r, book, moves, transit, to);

    const now = serverNow();
    const warnings = applyMoves(
      transaction,
      r,
      {
        moves,
        from: transit,
        to,
        stock,
        book,
        unitFields: { status: "in_stock" },
        movementType: "transfer_receive",
        transferId: input.transferId,
      },
      input,
      now,
    );
    stock.flush(transaction, r, now);
    transaction.update(t.transfer(input.transferId), {
      status: "received",
      receivedAt: now,
      receivedBy: input.actorUid,
      receivedByName: input.actorName,
      updatedAt: now,
    });
    return { warnings };
  });
}

// ------------------------------------------------------------------------------ devolver

export type ReturnTransferInput = Actor & {
  workspaceId: string;
  transferId: string;
  lines: Array<{ lineId: string; qty: number; unitIds: string[] }>;
  reason: string | null;
};

/**
 * Devolución punto → bodega (total o parcial), o rechazo de lo que sigue en camino. Las piezas
 * vuelven a la principal con su condición y, si la asignación generó cargo (crédito o pago por
 * adelantado), se revierte con un ajuste negativo por lo devuelto al precio congelado.
 */
export function returnTransfer(
  db: Firestore,
  input: ReturnTransferInput,
): Promise<{ amountCents: number; status: TransferStatus; warnings: string[] }> {
  // Fase 24: al terminar, revisa si algo cruzó su mínimo.
  return withLowStockCheck(db, input.workspaceId, (track) =>
    returnTransferTracked(db, input, track),
  );
}

async function returnTransferTracked(
  db: Firestore,
  input: ReturnTransferInput,
  track: (stock: StockBook) => void,
): Promise<{ amountCents: number; status: TransferStatus; warnings: string[] }> {
  const r = inventoryRefs(db, input.workspaceId);
  const t = transferRefs(db, input.workspaceId);
  const first = await t.transfer(input.transferId).get();
  if (!first.exists) throw new InventoryError(404, "La asignación no existe");
  const layerIds = await layerIdsFor(
    r,
    asLines(first.data()?.lines)
      .filter((line) => line.unitIds.length === 0)
      .map((line) => line.productId),
  );

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(t.transfer(input.transferId));
    const transfer = snapshot.data();
    if (!snapshot.exists || !transfer) throw new InventoryError(404, "La asignación no existe");
    if (transfer.status !== "sent" && transfer.status !== "received") {
      throw new InventoryError(409, "Esta asignación no tiene piezas por devolver");
    }
    const lines = asLines(transfer.lines);
    const source =
      transfer.status === "sent"
        ? transitLocationId(input.transferId)
        : String(transfer.toLocationId);

    const moves: Move[] = input.lines
      .filter((request) => request.qty > 0 || request.unitIds.length > 0)
      .map((request) => {
        const line = lines.find((candidate) => candidate.lineId === request.lineId);
        if (!line) throw new InventoryError(404, "Una línea de la devolución no existe");
        if (line.unitIds.length > 0) {
          const pending = lineOpenUnitIds(line);
          if (request.unitIds.length === 0 || request.unitIds.some((id) => !pending.includes(id))) {
            throw new InventoryError(
              409,
              `Elige series de “${line.productName}” que sigan asignadas`,
            );
          }
          return { line, qty: request.unitIds.length, unitIds: request.unitIds };
        }
        const outstanding = lineOutstanding(line);
        if (!Number.isInteger(request.qty) || request.qty < 1 || request.qty > outstanding) {
          throw new InventoryError(
            409,
            `De “${line.productName}” quedan ${pieces(outstanding)} por devolver`,
          );
        }
        return { line, qty: request.qty, unitIds: [] };
      });
    if (moves.length === 0) throw new InventoryError(400, "Elige qué se devuelve");

    const units = await readMany(
      transaction,
      moves.flatMap((move) => move.unitIds),
      r.unit,
    );
    for (const [id, unit] of units) {
      if (
        !unit ||
        unit.locationId !== source ||
        !["in_stock", "assigned"].includes(String(unit.status))
      ) {
        throw new InventoryError(
          409,
          `La serie ${text(unit?.serial) ?? id} ya no está en el punto (¿se vendió?)`,
        );
      }
    }
    const stock = await StockBook.load(transaction, r, stockKeys(moves, source, MAIN_LOCATION_ID));
    for (const move of moves) {
      if (move.unitIds.length > 0) continue;
      assertAvailable(
        stock,
        {
          productId: move.line.productId,
          condition: move.line.condition as Condition,
          locationId: source,
        },
        move.qty,
        { name: move.line.productName },
      );
    }
    const book = await LayerBook.load(transaction, r, layerIds);
    await ensureLayerTargets(transaction, r, book, moves, source, MAIN_LOCATION_ID);

    const now = serverNow();
    const warnings = applyMoves(
      transaction,
      r,
      {
        moves,
        from: source,
        to: MAIN_LOCATION_ID,
        stock,
        book,
        unitFields: { status: "in_stock", transferId: null },
        movementType: "transfer_return",
        transferId: input.transferId,
        reason: input.reason,
      },
      input,
      now,
    );
    stock.flush(transaction, r, now);
    track(stock);

    const amountCents = moves.reduce((sum, move) => sum + move.qty * move.line.branchPriceCents, 0);
    const nextLines = lines.map((line) => {
      const move = moves.find((candidate) => candidate.line.lineId === line.lineId);
      return move
        ? {
            ...line,
            returnedQty: line.returnedQty + move.qty,
            returnedUnitIds: [...line.returnedUnitIds, ...move.unitIds],
          }
        : line;
    });
    const allReturned = nextLines.every((line) => line.returnedQty >= line.qty);
    const status: TransferStatus = allReturned ? "returned" : (transfer.status as TransferStatus);

    if (transfer.paymentMode !== "consignment") {
      postLedgerEntry(
        db,
        transaction,
        input.workspaceId,
        {
          branchId: String(transfer.toLocationId),
          type: "adjustment",
          amountCents: -amountCents,
          refType: "transfer_return",
          refId: input.transferId,
          note: `Devolución ${String(transfer.folio)}${input.reason ? `: ${input.reason}` : ""}`,
          actorUid: input.actorUid,
          actorName: input.actorName,
        },
        now,
      );
    }

    transaction.update(t.transfer(input.transferId), {
      lines: nextLines,
      status,
      returns: [
        ...(Array.isArray(transfer.returns) ? transfer.returns : []),
        {
          at: now,
          byName: input.actorName,
          reason: input.reason,
          amountCents,
          lines: moves.map((move) => ({
            lineId: move.line.lineId,
            qty: move.qty,
            unitIds: move.unitIds,
          })),
        },
      ],
      updatedAt: now,
    });
    return { amountCents, status, warnings };
  });
}
