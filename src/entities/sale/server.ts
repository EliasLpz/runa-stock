import "server-only";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import {
  isStockLocation,
  SOLD_LOCATION_ID,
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
  checkLowStock,
  StockBook,
  text,
  writeMovement,
  type Actor,
  type Data,
  type Portion,
  type SellableChange,
  type StockKey,
} from "@/entities/inventory/server";
import { postLedgerEntry } from "@/entities/ledger/server";
import { linkTicket, readLinkableTicket, ticketRef } from "@/entities/ticket/server";
import { MAIN_LOCATION_ID } from "@/entities/location";
import {
  lineOpenUnitIds,
  lineOutstanding,
  type TransferLine,
} from "@/entities/transfer/model/schema";
import {
  formatSaleFolio,
  saleTotalCents,
  SHIPPING_LINE_LABEL,
  type PaymentMethod,
  type SaleConsumption,
  type SaleExtraLine,
  type SaleInput,
  type SaleLine,
  type SalePayment,
  type SaleStatus,
} from "./model/schema";
import { serverNow } from "@/shared/lib/server-clock";

/** Punto de entrada **sólo de servidor** de las ventas (FIX-2018). */
export { saleInputSchema } from "./model/schema";

function saleRefs(db: Firestore, workspaceId: string) {
  const root = db.collection("workspaces").doc(workspaceId);
  return {
    sale: (id: string) => root.collection("sales").doc(id),
    saleCost: (id: string) => root.collection("saleCosts").doc(id),
    counter: () => root.collection("counters").doc("sales"),
    // El cliente es el vínculo de la ubicación (séptima tanda): un punto sólo vende a los suyos.
    customer: (locationId: string, id: string) =>
      root.collection("customerLinks").doc(`${locationId}__${id}`),
    pricing: (id: string) => root.collection("productPricing").doc(id),
    transfer: (id: string) => root.collection("transfers").doc(id),
    transfers: () => root.collection("transfers"),
    quotation: (id: string) => root.collection("quotations").doc(id),
  };
}

function pieces(qty: number) {
  return `${qty} pieza${qty === 1 ? "" : "s"}`;
}

function asTransferLines(value: unknown): TransferLine[] {
  return Array.isArray(value) ? (value as TransferLine[]) : [];
}

const NO_TRANSFER_WARNING =
  "Algunas piezas no se encontraron en ninguna asignación del punto: no generan cargo de consignación.";

/** Ubicación y estado de una venta, para que la ruta decida quién puede tocarla. */
export async function loadSaleHeader(
  db: Firestore,
  workspaceId: string,
  saleId: string,
): Promise<{ locationId: string; status: SaleStatus } | null> {
  const snapshot = await saleRefs(db, workspaceId).sale(saleId).get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) return null;
  return { locationId: String(data.locationId), status: data.status as SaleStatus };
}

type SaleCostLine = { lineId: string; productId: string; costCents: number; portions: Portion[] };

// ------------------------------------------------------------------------------ vender

export type CreateSaleInput = Actor & { workspaceId: string; sale: SaleInput };

/**
 * Lo que agrega una cotización al volverse venta (Fase 8): conceptos libres, descuento, sus
 * anticipos y su propio documento, que se lee y se escribe dentro de la misma transacción. Si no
 * alcanza el stock por cantidad, avisa y deja el inventario en negativo (D-8.3).
 */
export type SaleFromQuotation = {
  /** `null` en el pedido cobrado al pedir (Fase 18.5), que usa el mismo camino. */
  quotationId: string | null;
  /** El pedido de la tienda cobrado al pedir: la venta queda `origin: ticket` de ese ticket. */
  fromTicket?: string;
  /** Sin cliente del directorio: el nombre y teléfono que dejó en la tienda. */
  customer?: { name: string; phone: string | null };
  extraLines: SaleExtraLine[];
  discountCents: number;
  discountReason: string | null;
  payments: SalePayment[];
  /**
   * Al entregar su ticket no se avisa y sigue: si no alcanza, no se aprueba (no se entrega lo que
   * no hay).
   */
  strictStock?: boolean;
  read: (transaction: Transaction) => Promise<void>;
  write: (
    transaction: Transaction,
    sale: { saleId: string; folio: string; now: number; warnings: string[] },
  ) => void;
};

export const shortageWarning = (name: string, missing: number) =>
  `Faltaban ${pieces(missing)} de “${name}”: el inventario de aquí quedó en negativo.`;

/**
 * Vende (D-7.1 a D-7.5): descuenta de la ubicación activa (stock, unidades `sold`, capas de costo
 * consumidas FIFO) y deja un movimiento `sale` por línea. En un punto, cada pieza se ata a la
 * asignación de donde salió (series por su `transferId`, piezas por cantidad FIFO) y lo que vino en
 * consignación carga al punto su precio a punto. El costo va en `saleCosts` (sólo admin).
 * Avisa y no bloquea: bajo costo (principal) o bajo precio a punto (punto).
 */
export async function createSale(
  db: Firestore,
  input: CreateSaleInput,
  quotation?: SaleFromQuotation,
): Promise<{ saleId: string; folio: string; warnings: string[] }> {
  const r = inventoryRefs(db, input.workspaceId);
  const s = saleRefs(db, input.workspaceId);
  const { sale } = input;
  const locationId = sale.locationId;
  if (!isStockLocation(locationId)) throw new InventoryError(400, "Ubicación inválida");
  const atBranch = locationId !== MAIN_LOCATION_ID;

  const seen = new Set<string>();
  for (const line of sale.lines) {
    if (line.unitIds.length > 0) continue;
    const key = `${line.productId}|${line.condition}`;
    if (seen.has(key)) {
      throw new InventoryError(400, "Un producto en la misma condición va en una sola línea");
    }
    seen.add(key);
  }
  const allUnitIds = sale.lines.flatMap((line) => line.unitIds);
  if (new Set(allUnitIds).size !== allUnitIds.length) {
    throw new InventoryError(400, "Una serie aparece en dos líneas");
  }
  if (sale.shippingCents && !sale.ticketId) {
    throw new InventoryError(400, "El envío sólo va en la venta de un pedido de la tienda");
  }
  const extraLines: SaleExtraLine[] = quotation
    ? quotation.extraLines
    : sale.shippingCents
      ? [
          {
            lineId: `x0${shortId().slice(0, 8)}`,
            description: SHIPPING_LINE_LABEL,
            qty: 1,
            unitPriceCents: sale.shippingCents,
            kind: "shipping",
          },
        ]
      : [];
  const discountCents = quotation?.discountCents ?? 0;
  const totalCents = saleTotalCents([...sale.lines, ...extraLines]) - discountCents;
  const payments: SalePayment[] = quotation
    ? quotation.payments
    : sale.paidCents > 0
      ? [
          {
            at: 0,
            amountCents: sale.paidCents,
            method: sale.method,
            byName: input.actorName,
            reference: sale.reference ?? null,
          },
        ]
      : [];
  const paidCents = payments.reduce((sum, payment) => sum + payment.amountCents, 0);
  if (totalCents < 0) throw new InventoryError(400, "El descuento no puede pasar del total");
  if (paidCents > totalCents) {
    throw new InventoryError(400, "Lo cobrado no puede pasar del total");
  }

  const quantityProducts = [
    ...new Set(sale.lines.filter((l) => l.unitIds.length === 0).map((l) => l.productId)),
  ];
  const layerIds = (
    await Promise.all(quantityProducts.map((id) => queryLayerIds(r, "productId", id)))
  ).flat();
  const branchTransferIds = atBranch
    ? (
        await s
          .transfers()
          .where("toLocationId", "==", locationId)
          .where("status", "==", "received")
          .get()
      ).docs.map((document) => document.id)
    : [];
  const saleId = shortId();

  let sellable: SellableChange[] = [];
  const result = await db.runTransaction(async (transaction) => {
    sellable = [];
    // --- lecturas
    const counter = await transaction.get(s.counter());
    if (quotation) await quotation.read(transaction);
    const ticket =
      !quotation && sale.ticketId ? ticketRef(db, input.workspaceId, sale.ticketId) : null;
    if (ticket) await readLinkableTicket(transaction, ticket, locationId, "saleId");
    let locationName = "Bodega principal";
    if (atBranch) {
      const branchSnapshot = await transaction.get(r.branch(locationId));
      const branch = branchSnapshot.data();
      if (!branchSnapshot.exists || !branch) throw new InventoryError(404, "El punto no existe");
      if (branch.status !== "active") {
        throw new InventoryError(409, `“${text(branch.name) ?? "El punto"}” no está activo`);
      }
      locationName = text(branch.name) ?? "Punto";
    }
    let customer: Data | null = null;
    if (sale.customerId) {
      const snapshot = await transaction.get(s.customer(locationId, sale.customerId));
      customer = snapshot.exists ? (snapshot.data() ?? null) : null;
      if (!customer || customer.archivedAt) throw new InventoryError(404, "El cliente no existe");
    }

    const products = await readMany(
      transaction,
      sale.lines.map((line) => line.productId),
      r.product,
    );
    const units = await readMany(transaction, allUnitIds, r.unit);
    const stockKeyOf = (productId: string, condition: Condition): StockKey => ({
      productId,
      condition,
      locationId,
    });
    const stock = await StockBook.load(
      transaction,
      r,
      sale.lines.map((line) => stockKeyOf(line.productId, line.condition)),
    );
    const book = await LayerBook.load(transaction, r, layerIds);
    const unitCosts = await readMany(transaction, allUnitIds, r.unitCost);
    const avgCosts = atBranch
      ? new Map()
      : await readMany(transaction, quantityProducts, r.productCost);
    const pricing = atBranch
      ? new Map<string, Data | null>()
      : await readMany(
          transaction,
          sale.lines.map((line) => line.productId),
          s.pricing,
        );
    const unitTransferIds = [...units.values()]
      .map((unit) => text(unit?.transferId))
      .filter((id): id is string => id !== null);
    const transfers = atBranch
      ? await readMany(transaction, [...branchTransferIds, ...unitTransferIds], s.transfer)
      : new Map<string, Data | null>();

    // --- validación y armado
    const warnings: string[] = [];
    const transferLines = new Map<string, TransferLine[]>();
    for (const [id, data] of transfers) {
      if (data && data.toLocationId === locationId) {
        transferLines.set(id, asTransferLines(data.lines));
      }
    }
    const consignmentOf = (transferId: string) =>
      transfers.get(transferId)?.paymentMode === "consignment";
    const fifoTransfers = [...transferLines.keys()].sort(
      (a, b) =>
        num(transfers.get(a)?.sentAt ?? transfers.get(a)?.createdAt) -
          num(transfers.get(b)?.sentAt ?? transfers.get(b)?.createdAt) || a.localeCompare(b),
    );

    const costLines: SaleCostLine[] = [];
    let pendingCost = false;
    const lines: SaleLine[] = sale.lines.map((line, index) => {
      const product = products.get(line.productId);
      if (!product) throw new InventoryError(404, "Un producto de la venta no existe");
      const name = productLabel(product);
      const serialized = product.serialized === true;
      if (serialized && line.unitIds.length !== line.qty) {
        throw new InventoryError(400, `Elige las ${pieces(line.qty)} (series) de “${name}”`);
      }
      if (!serialized && line.unitIds.length > 0) {
        throw new InventoryError(400, `“${name}” no se maneja por serie`);
      }
      const lineId = `s${index}${shortId().slice(0, 8)}`;
      const serials = line.unitIds.map((unitId) => {
        const unit = units.get(unitId);
        if (!unit || unit.productId !== line.productId) {
          throw new InventoryError(404, "Una de las series no existe");
        }
        const serial = text(unit.serial) ?? unitId;
        if (
          unit.status !== "in_stock" ||
          unit.locationId !== locationId ||
          unit.condition !== line.condition
        ) {
          throw new InventoryError(409, `La serie ${serial} no está disponible aquí`);
        }
        return serial;
      });
      let short = 0;
      if (!serialized) {
        const key = stockKeyOf(line.productId, line.condition);
        if (quotation && !quotation.strictStock) {
          short = Math.max(0, line.qty - Math.max(0, stock.qty(key)));
          if (short > 0) warnings.push(shortageWarning(name, short));
        } else {
          assertAvailable(stock, key, line.qty, product);
        }
      }

      // Costo: lo de la serie o FIFO de capas.
      let costCents = 0;
      let portions: Portion[] = [];
      if (serialized) {
        for (const unitId of line.unitIds) {
          const cost = unitCosts.get(unitId);
          costCents += num(cost?.costCents) + num(cost?.repairCostsCents);
        }
      } else {
        const taken = book.take(
          book.candidates(stockKeyOf(line.productId, line.condition)),
          line.qty,
        );
        portions = taken.portions;
        costCents = portions.reduce((sum, portion) => sum + portion.costCents, 0);
        if (taken.covered < line.qty - short) warnings.push(MISSING_LAYER_WARNING);
        // Lo que faltó no tiene costo todavía: la utilidad queda provisional.
        if (short > 0 || portions.some((portion) => book.isPending(portion.layerId))) {
          pendingCost = true;
        }
      }
      costLines.push({ lineId, productId: line.productId, costCents, portions });

      // De qué asignación sale (sólo en un punto).
      const consumption: SaleConsumption[] = [];
      const take = (transferId: string, transferLine: TransferLine, qty: number, ids: string[]) => {
        const existing = consumption.find(
          (entry) => entry.transferId === transferId && entry.lineId === transferLine.lineId,
        );
        if (existing) {
          existing.qty += qty;
          existing.unitIds.push(...ids);
        } else {
          consumption.push({
            transferId,
            lineId: transferLine.lineId,
            qty,
            unitIds: [...ids],
            branchPriceCents: transferLine.branchPriceCents,
            consignment: consignmentOf(transferId),
          });
        }
        // Lo tomado se marca enseguida para que la siguiente línea no lo vuelva a contar.
        transferLine.soldQty = (transferLine.soldQty ?? 0) + qty;
        transferLine.soldUnitIds = [...(transferLine.soldUnitIds ?? []), ...ids];
      };
      if (atBranch) {
        let uncovered = 0;
        if (serialized) {
          for (const unitId of line.unitIds) {
            const transferId = text(units.get(unitId)?.transferId);
            const transferLine = transferId
              ? transferLines
                  .get(transferId)
                  ?.find((candidate) => lineOpenUnitIds(candidate).includes(unitId))
              : undefined;
            if (transferId && transferLine) take(transferId, transferLine, 1, [unitId]);
            else uncovered += 1;
          }
        } else {
          let left = line.qty;
          const passes = [
            (candidate: TransferLine) => candidate.condition === line.condition,
            () => true,
          ];
          for (const matches of passes) {
            for (const transferId of fifoTransfers) {
              for (const candidate of transferLines.get(transferId) ?? []) {
                if (left <= 0) break;
                if (candidate.productId !== line.productId || candidate.unitIds.length > 0) {
                  continue;
                }
                if (!matches(candidate)) continue;
                const qty = Math.min(left, lineOutstanding(candidate));
                if (qty <= 0) continue;
                take(transferId, candidate, qty, []);
                left -= qty;
              }
            }
          }
          uncovered = left;
        }
        if (uncovered > short) warnings.push(NO_TRANSFER_WARNING);
      }

      const refPriceCents = atBranch
        ? (consumption[0]?.branchPriceCents ?? null)
        : (() => {
            // El piso que puso la principal: el más bajo de preferente y mayoreo (Fase 27).
            const data = pricing.get(line.productId);
            const floor = [data?.directPriceCents, data?.wholesalePriceCents].filter(
              (value): value is number => typeof value === "number",
            );
            return floor.length > 0 ? Math.min(...floor) : null;
          })();

      // Avisa y no bloquea.
      if (atBranch) {
        if (consumption.some((entry) => line.unitPriceCents < entry.branchPriceCents)) {
          warnings.push(`“${name}” se vendió por debajo del precio a punto.`);
        }
      } else {
        const below = serialized
          ? line.unitPriceCents * line.qty < costCents
          : line.unitPriceCents < num(avgCosts.get(line.productId)?.avgCostCents);
        if (below) warnings.push(`“${name}” se vendió por debajo de su costo.`);
      }

      return {
        lineId,
        productId: line.productId,
        productName: name,
        condition: line.condition,
        qty: line.qty,
        unitIds: line.unitIds,
        serials,
        unitPriceCents: line.unitPriceCents,
        refPriceCents,
        consumption,
      };
    });

    // --- escrituras
    const now = serverNow();
    const sequence = num(counter.data()?.next) || 1;
    const folio = formatSaleFolio(sequence);
    transaction.set(s.counter(), { next: sequence + 1 }, { merge: true });

    for (const line of lines) {
      stock.add(stockKeyOf(line.productId, line.condition), -line.qty);
      for (const unitId of line.unitIds) {
        transaction.update(r.unit(unitId), {
          status: "sold",
          locationId: SOLD_LOCATION_ID,
          lastLocationId: locationId,
          saleId,
          soldAt: now,
          updatedAt: now,
        });
        transaction.set(
          r.unitCost(unitId),
          { saleId, soldAt: now, updatedAt: now },
          { merge: true },
        );
      }
      writeMovement(
        transaction,
        r,
        {
          type: "sale",
          productId: line.productId,
          unitIds: line.unitIds,
          qty: line.qty,
          from: locationId,
          to: SOLD_LOCATION_ID,
          fromCondition: line.condition,
          condition: line.condition,
          saleId,
          transferId: line.consumption.length === 1 ? line.consumption[0].transferId : null,
        },
        input,
        now,
      );
    }
    book.consume(
      costLines.flatMap((line) => line.portions),
      now,
    );
    book.flush(transaction, r);
    sellable = stock.sellableChanges();
    stock.flush(transaction, r, now);

    const touchedTransfers = new Set(
      lines.flatMap((line) => line.consumption.map((entry) => entry.transferId)),
    );
    for (const transferId of touchedTransfers) {
      transaction.update(s.transfer(transferId), {
        lines: transferLines.get(transferId) ?? [],
        updatedAt: now,
      });
    }
    const consignedCents = lines
      .flatMap((line) => line.consumption)
      .filter((entry) => entry.consignment)
      .reduce((sum, entry) => sum + entry.qty * entry.branchPriceCents, 0);
    if (atBranch && consignedCents > 0) {
      postLedgerEntry(
        db,
        transaction,
        input.workspaceId,
        {
          branchId: locationId,
          type: "charge",
          amountCents: consignedCents,
          refType: "sale",
          refId: saleId,
          note: `Venta ${folio} (consignación)`,
          actorUid: input.actorUid,
          actorName: input.actorName,
        },
        now,
      );
    }

    transaction.set(s.saleCost(saleId), {
      locationId,
      totalCostCents: costLines.reduce((sum, line) => sum + line.costCents, 0),
      pending: pendingCost,
      lines: costLines,
      createdAt: now,
      cancelledAt: null,
    });
    transaction.set(s.sale(saleId), {
      folio,
      locationId,
      locationName,
      origin: quotation?.fromTicket
        ? "ticket"
        : quotation
          ? "quotation"
          : ticket
            ? "ticket"
            : sale.origin,
      originId:
        quotation?.fromTicket ?? quotation?.quotationId ?? (ticket ? sale.ticketId : null) ?? null,
      status: "completed",
      customerId: sale.customerId,
      customerName: customer ? (text(customer.name) ?? null) : (quotation?.customer?.name ?? null),
      customerPhone: customer
        ? (text(customer.phone) ?? null)
        : (quotation?.customer?.phone ?? null),
      lines,
      extraLines,
      discountCents,
      discountReason: quotation?.discountReason ?? null,
      totalCents,
      paidCents,
      payments: payments.map((payment) => ({ ...payment, at: payment.at || now })),
      notes: sale.notes,
      soldBy: input.actorUid,
      soldByName: input.actorName,
      createdAt: now,
      cancelledAt: null,
      cancelledBy: null,
      cancelledByName: null,
      cancelReason: null,
      updatedAt: now,
    });
    const uniqueWarnings = [...new Set(warnings)];
    quotation?.write(transaction, { saleId, folio, now, warnings: uniqueWarnings });
    if (ticket) {
      linkTicket(
        transaction,
        ticket,
        "saleId",
        saleId,
        sale.deliverTicket ? { now, byName: input.actorName } : null,
      );
    }
    return { saleId, folio, warnings: uniqueWarnings };
  });
  // Fase 24: si algo cruzó su mínimo, se avisa (nunca tumba la venta).
  await checkLowStock(db, input.workspaceId, sellable);
  return result;
}

/** La cotización de la que salió una venta, si salió de una. */
function quotationOf(sale: Data, s: ReturnType<typeof saleRefs>) {
  const id = sale.origin === "quotation" ? text(sale.originId) : null;
  return id ? s.quotation(id) : null;
}

// ------------------------------------------------------------------------------ cancelar

export type CancelSaleInput = Actor & { workspaceId: string; saleId: string; reason: string };

/**
 * Cancelar (D-7.6): movimiento inverso, nunca borrar. Las piezas vuelven a la ubicación de la
 * venta con su condición y su costo a sus capas; lo vendido de cada asignación se descuenta y lo
 * que se cargó por consignación se revierte con un ajuste.
 */
export async function cancelSale(
  db: Firestore,
  input: CancelSaleInput,
): Promise<{ status: SaleStatus }> {
  const r = inventoryRefs(db, input.workspaceId);
  const s = saleRefs(db, input.workspaceId);

  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(s.sale(input.saleId));
    const sale = snapshot.data();
    if (!snapshot.exists || !sale) throw new InventoryError(404, "La venta no existe");
    if (sale.status !== "completed") throw new InventoryError(409, "Esta venta ya se canceló");
    const costSnapshot = await transaction.get(s.saleCost(input.saleId));
    const costLines = (costSnapshot.data()?.lines ?? []) as SaleCostLine[];
    const lines = (Array.isArray(sale.lines) ? sale.lines : []) as SaleLine[];
    const locationId = String(sale.locationId);

    const unitIds = lines.flatMap((line) => line.unitIds);
    const units = await readMany(transaction, unitIds, r.unit);
    for (const [id, unit] of units) {
      if (!unit || unit.status !== "sold" || unit.saleId !== input.saleId) {
        throw new InventoryError(409, `La serie ${text(unit?.serial) ?? id} ya no está vendida`);
      }
    }
    const stock = await StockBook.load(
      transaction,
      r,
      lines.map((line) => ({ productId: line.productId, condition: line.condition, locationId })),
    );
    const portions = costLines.flatMap((line) => line.portions ?? []);
    const book = await LayerBook.load(
      transaction,
      r,
      portions.map((portion) => portion.layerId),
    );
    const transferIds = [
      ...new Set(lines.flatMap((line) => line.consumption.map((entry) => entry.transferId))),
    ];
    const transfers = await readMany(transaction, transferIds, s.transfer);
    const quotationRef = quotationOf(sale, s);
    const quotationSnapshot = quotationRef ? await transaction.get(quotationRef) : null;
    // El ticket de la tienda que se cerró con esta venta (directa o por su cotización).
    const ticketId =
      sale.origin === "ticket"
        ? text(sale.originId)
        : text(quotationSnapshot?.data()?.ticketId ?? null);
    const ticketDoc = ticketId ? ticketRef(db, input.workspaceId, ticketId) : null;
    const ticketData = ticketDoc ? (await transaction.get(ticketDoc)).data() : undefined;

    // --- escrituras
    const now = serverNow();
    for (const line of lines) {
      stock.add({ productId: line.productId, condition: line.condition, locationId }, line.qty);
      for (const unitId of line.unitIds) {
        transaction.update(r.unit(unitId), {
          status: "in_stock",
          locationId,
          saleId: null,
          soldAt: null,
          updatedAt: now,
        });
        transaction.set(
          r.unitCost(unitId),
          { saleId: null, soldAt: null, updatedAt: now },
          { merge: true },
        );
      }
      writeMovement(
        transaction,
        r,
        {
          type: "sale_cancel",
          productId: line.productId,
          unitIds: line.unitIds,
          qty: line.qty,
          from: SOLD_LOCATION_ID,
          to: locationId,
          fromCondition: line.condition,
          condition: line.condition,
          reason: input.reason,
          saleId: input.saleId,
        },
        input,
        now,
      );
    }
    book.restore(
      portions.filter((portion) => book.all().some((layer) => layer.id === portion.layerId)),
      now,
    );
    book.flush(transaction, r);
    stock.flush(transaction, r, now);

    for (const transferId of transferIds) {
      const transfer = transfers.get(transferId);
      if (!transfer) continue;
      const nextLines = asTransferLines(transfer.lines).map((transferLine) => {
        const entries = lines
          .flatMap((line) => line.consumption)
          .filter(
            (entry) => entry.transferId === transferId && entry.lineId === transferLine.lineId,
          );
        if (entries.length === 0) return transferLine;
        const qty = entries.reduce((sum, entry) => sum + entry.qty, 0);
        const ids = entries.flatMap((entry) => entry.unitIds);
        return {
          ...transferLine,
          soldQty: Math.max(0, (transferLine.soldQty ?? 0) - qty),
          soldUnitIds: (transferLine.soldUnitIds ?? []).filter((id) => !ids.includes(id)),
        };
      });
      transaction.update(s.transfer(transferId), { lines: nextLines, updatedAt: now });
    }
    const consignedCents = lines
      .flatMap((line) => line.consumption)
      .filter((entry) => entry.consignment)
      .reduce((sum, entry) => sum + entry.qty * entry.branchPriceCents, 0);
    if (locationId !== MAIN_LOCATION_ID && consignedCents > 0) {
      postLedgerEntry(
        db,
        transaction,
        input.workspaceId,
        {
          branchId: locationId,
          type: "adjustment",
          amountCents: -consignedCents,
          refType: "sale",
          refId: input.saleId,
          note: `Venta ${String(sale.folio)} cancelada: ${input.reason}`,
          actorUid: input.actorUid,
          actorName: input.actorName,
        },
        now,
      );
    }

    if (costSnapshot.exists) {
      transaction.update(s.saleCost(input.saleId), { cancelledAt: now });
    }
    // La cotización vuelve a "emitida" con sus anticipos: se puede volver a aprobar o rechazar.
    if (quotationRef && quotationSnapshot?.data()?.saleId === input.saleId) {
      transaction.update(quotationRef, {
        status: "sent",
        saleId: null,
        saleFolio: null,
        approvedAt: null,
        approvedByName: null,
        updatedAt: now,
      });
    }
    // Sin venta no hay entrega: el ticket se suelta (y si ya estaba entregado vuelve a "Listo para
    // entregar"). Ahí el equipo decide: venderlo o aprobar su cotización otra vez, o cancelarlo.
    if (ticketDoc && ticketData?.saleId === input.saleId) {
      transaction.update(ticketDoc, {
        saleId: null,
        ...(ticketData.status === "delivered"
          ? { status: "ready", updatedAt: now, updatedByName: input.actorName }
          : {}),
      });
    }
    transaction.update(s.sale(input.saleId), {
      status: "cancelled",
      cancelledAt: now,
      cancelledBy: input.actorUid,
      cancelledByName: input.actorName,
      cancelReason: input.reason,
      updatedAt: now,
    });
    return { status: "cancelled" as const };
  });
}

// ------------------------------------------------------------------------------ abonos

export type AddSalePaymentInput = Actor & {
  workspaceId: string;
  saleId: string;
  amountCents: number;
  method: PaymentMethod;
  /** Fase 17: folio de la terminal o del banco. */
  reference?: string | null;
};

/** Abono a una venta con saldo (pago parcial al vender). No pasa del total. */
export async function addSalePayment(
  db: Firestore,
  input: AddSalePaymentInput,
): Promise<{ paidCents: number }> {
  const s = saleRefs(db, input.workspaceId);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(s.sale(input.saleId));
    const sale = snapshot.data();
    if (!snapshot.exists || !sale) throw new InventoryError(404, "La venta no existe");
    if (sale.status !== "completed") throw new InventoryError(409, "La venta está cancelada");
    const quotationRef = quotationOf(sale, s);
    const quotationSnapshot = quotationRef ? await transaction.get(quotationRef) : null;
    const balance = num(sale.totalCents) - num(sale.paidCents);
    if (input.amountCents < 1 || input.amountCents > balance) {
      throw new InventoryError(409, "El abono no puede pasar de lo que falta por cobrar", {
        balanceCents: Math.max(0, balance),
      });
    }
    const now = serverNow();
    const paidCents = num(sale.paidCents) + input.amountCents;
    const payment = {
      at: now,
      amountCents: input.amountCents,
      method: input.method,
      byName: input.actorName,
      reference: input.reference ?? null,
    };
    transaction.update(s.sale(input.saleId), {
      paidCents,
      payments: [...(Array.isArray(sale.payments) ? sale.payments : []), payment],
      updatedAt: now,
    });
    // Venta de una cotización: el abono también se ve en la cotización.
    const quotation = quotationSnapshot?.data();
    if (quotationRef && quotation?.saleId === input.saleId) {
      transaction.update(quotationRef, {
        paidCents: num(quotation.paidCents) + input.amountCents,
        payments: [...(Array.isArray(quotation.payments) ? quotation.payments : []), payment],
        updatedAt: now,
      });
    }
    return { paidCents };
  });
}
