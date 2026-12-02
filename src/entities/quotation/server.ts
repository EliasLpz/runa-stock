import "server-only";
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import {
  inventoryRefs,
  InventoryError,
  num,
  productLabel,
  readMany,
  shortId,
  text,
  type Actor,
  type Data,
} from "@/entities/inventory/server";
import { MAIN_LOCATION_ID } from "@/entities/location";
import type { PaymentMethod, SaleLineInput, SalePayment } from "@/entities/sale/model/schema";
import { addSalePayment, createSale } from "@/entities/sale/server";
import { linkTicket, readLinkableTicket, ticketRef } from "@/entities/ticket/server";
import { parsePdfSettings, PDF_SETTINGS_DOC_ID } from "@/entities/pdf-settings/model/schema";
import {
  DAY_MS,
  discountFromPct,
  duplicateProductLine,
  formatQuotationFolio,
  quotationTotals,
  type QuotationInput,
  type QuotationLine,
  type QuotationStatus,
} from "./model/schema";
import { serverNow } from "@/shared/lib/server-clock";

/** Punto de entrada **sólo de servidor** de las cotizaciones (FIX-2018). */
export { quotationInputSchema, quotationPaymentInputSchema } from "./model/schema";

function quotationRefs(db: Firestore, workspaceId: string) {
  const root = db.collection("workspaces").doc(workspaceId);
  return {
    quotation: (id: string) => root.collection("quotations").doc(id),
    counter: () => root.collection("counters").doc("quotations"),
    // El cliente es el vínculo de la ubicación (séptima tanda): un punto sólo vende a los suyos.
    customer: (locationId: string, id: string) =>
      root.collection("customerLinks").doc(`${locationId}__${id}`),
    pdfSettings: () => root.collection("pdfSettings").doc(PDF_SETTINGS_DOC_ID),
  };
}

type Scope = Actor & { workspaceId: string; quotationId: string };

/** Ubicación y estado de una cotización, para que la ruta decida quién puede tocarla. */
export async function loadQuotationHeader(
  db: Firestore,
  workspaceId: string,
  quotationId: string,
): Promise<{ locationId: string; status: QuotationStatus } | null> {
  const snapshot = await quotationRefs(db, workspaceId).quotation(quotationId).get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) return null;
  return { locationId: String(data.locationId), status: data.status as QuotationStatus };
}

async function readQuotation(transaction: Transaction, ref: DocumentReference) {
  const snapshot = await transaction.get(ref);
  const data = snapshot.data();
  if (!snapshot.exists || !data) throw new InventoryError(404, "La cotización no existe");
  return data;
}

function asLines(value: unknown): QuotationLine[] {
  return Array.isArray(value) ? (value as QuotationLine[]) : [];
}

function asPayments(value: unknown): SalePayment[] {
  return Array.isArray(value) ? (value as SalePayment[]) : [];
}

// ------------------------------------------------------------------------------ borrador

export type SaveQuotationInput = Actor & {
  workspaceId: string;
  /** `null` crea un borrador nuevo. */
  quotationId: string | null;
  quotation: QuotationInput;
};

/**
 * Crea o reescribe un borrador (D-8.1, D-8.2). Sólo un borrador se edita: emitida, aprobada o
 * rechazada ya no. El nombre del producto y del cliente se congelan aquí.
 */
export async function saveQuotation(
  db: Firestore,
  input: SaveQuotationInput,
): Promise<{ quotationId: string; folio: string }> {
  const r = inventoryRefs(db, input.workspaceId);
  const q = quotationRefs(db, input.workspaceId);
  const { quotation } = input;
  if (duplicateProductLine(quotation.lines)) {
    throw new InventoryError(400, "Un producto en la misma condición va en una sola línea");
  }
  const quotationId = input.quotationId ?? shortId();

  return db.runTransaction(async (transaction) => {
    // --- lecturas
    const existing = input.quotationId
      ? await readQuotation(transaction, q.quotation(quotationId))
      : null;
    if (existing && existing.status !== "draft") {
      throw new InventoryError(409, "Sólo se edita un borrador");
    }
    if (existing && existing.locationId !== quotation.locationId) {
      throw new InventoryError(400, "La cotización es de otra ubicación");
    }
    const counter = existing ? null : await transaction.get(q.counter());
    const pdfSettings = parsePdfSettings((await transaction.get(q.pdfSettings())).data());
    let locationName = "Bodega principal";
    if (quotation.locationId !== MAIN_LOCATION_ID) {
      const branch = (await transaction.get(r.branch(quotation.locationId))).data();
      if (!branch) throw new InventoryError(404, "El punto no existe");
      locationName = text(branch.name) ?? "Punto";
    }
    const customer = (
      await transaction.get(q.customer(quotation.locationId, quotation.customerId))
    ).data();
    if (!customer || customer.archivedAt) throw new InventoryError(404, "El cliente no existe");
    const productIds = quotation.lines.flatMap((line) =>
      line.kind === "product" ? [line.productId] : [],
    );
    const products = await readMany(transaction, productIds, r.product);
    const ticket =
      !existing && quotation.ticketId ? ticketRef(db, input.workspaceId, quotation.ticketId) : null;
    if (ticket) await readLinkableTicket(transaction, ticket, quotation.locationId, "quotationId");

    // --- armado
    const lines: QuotationLine[] = quotation.lines.map((line, index) => {
      const lineId = `q${index}${shortId().slice(0, 8)}`;
      if (line.kind === "free") {
        return {
          lineId,
          kind: "free",
          productId: null,
          description: line.description,
          condition: null,
          serialized: false,
          qty: line.qty,
          unitPriceCents: line.unitPriceCents,
        };
      }
      const product = products.get(line.productId);
      if (!product || product.archivedAt) {
        throw new InventoryError(404, "Un producto de la cotización no existe");
      }
      return {
        lineId,
        kind: "product",
        productId: line.productId,
        description: productLabel(product),
        condition: line.condition,
        serialized: product.serialized === true,
        qty: line.qty,
        unitPriceCents: line.unitPriceCents,
      };
    });
    const subtotalCents = lines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0);
    const totals = quotationTotals(lines, discountFromPct(subtotalCents, quotation.discountPct));

    // --- escrituras
    const now = serverNow();
    let folio = text(existing?.folio) ?? "";
    if (!existing) {
      const sequence = num(counter?.data()?.next) || 1;
      folio = formatQuotationFolio(sequence);
      transaction.set(q.counter(), { next: sequence + 1 }, { merge: true });
    }
    const body = {
      locationId: quotation.locationId,
      locationName,
      customerId: quotation.customerId,
      customerName: text(customer.name),
      customerPhone: text(customer.phone),
      lines,
      ...totals,
      discountPct: totals.discountCents > 0 ? quotation.discountPct : 0,
      discountReason: totals.discountCents > 0 ? quotation.discountReason : null,
      taxPct: pdfSettings.taxPct,
      validDays: quotation.validDays,
      terms: quotation.terms,
      notes: quotation.notes,
      updatedAt: now,
    };
    if (existing) {
      transaction.update(q.quotation(quotationId), body);
    } else {
      transaction.set(q.quotation(quotationId), {
        ...body,
        folio,
        status: "draft",
        validUntil: null,
        paidCents: 0,
        payments: [],
        saleId: null,
        saleFolio: null,
        ticketId: ticket ? quotation.ticketId : null,
        createdBy: input.actorUid,
        createdByName: input.actorName,
        createdAt: now,
        issuedAt: null,
        issuedByName: null,
        approvedAt: null,
        approvedByName: null,
        rejectedAt: null,
        rejectedByName: null,
        rejectReason: null,
      });
    }
    if (ticket) linkTicket(transaction, ticket, "quotationId", quotationId);
    return { quotationId, folio };
  });
}

// ------------------------------------------------------------------------------ estados

async function transition(
  db: Firestore,
  input: Scope,
  from: QuotationStatus[],
  deniedMessage: string,
  patch: (data: Data, now: number) => Data & { status: QuotationStatus },
): Promise<{ status: QuotationStatus }> {
  const ref = quotationRefs(db, input.workspaceId).quotation(input.quotationId);
  return db.runTransaction(async (transaction) => {
    const data = await readQuotation(transaction, ref);
    if (!from.includes(data.status as QuotationStatus)) {
      throw new InventoryError(409, deniedMessage);
    }
    const now = serverNow();
    const next = { ...patch(data, now), updatedAt: now };
    transaction.update(ref, next);
    return { status: next.status };
  });
}

/** Emitir (D-8.1): queda congelada y corre su vigencia. */
export function issueQuotation(db: Firestore, input: Scope) {
  return transition(db, input, ["draft"], "Sólo se emite un borrador", (data, now) => ({
    status: "sent",
    issuedAt: now,
    issuedByName: input.actorName,
    validUntil: now + Math.max(1, num(data.validDays)) * DAY_MS,
  }));
}

/** Rechazar (terminal): los anticipos, si hubo, se devuelven por fuera. */
export function rejectQuotation(db: Firestore, input: Scope & { reason: string | null }) {
  return transition(db, input, ["sent"], "Sólo se rechaza una cotización emitida", (_, now) => ({
    status: "rejected",
    rejectedAt: now,
    rejectedByName: input.actorName,
    rejectReason: input.reason,
  }));
}

/**
 * Descongelar (sólo admin, D-8.1): una emitida o rechazada vuelve a borrador para corregirla. Una
 * aprobada no: primero se cancela su venta (y vuelve a emitida).
 */
export function reopenQuotation(db: Firestore, input: Scope) {
  return transition(
    db,
    input,
    ["sent", "rejected"],
    "Una cotización aprobada no se descongela: cancela su venta primero",
    () => ({
      status: "draft",
      issuedAt: null,
      issuedByName: null,
      validUntil: null,
      rejectedAt: null,
      rejectedByName: null,
      rejectReason: null,
    }),
  );
}

// ------------------------------------------------------------------------------ pagos

/**
 * Pago (D-8.4): en una emitida es un anticipo que pasa a la venta al aprobar; en una aprobada es
 * un abono a su venta (y la venta lo refleja en la cotización). No pasa del total.
 */
export async function addQuotationPayment(
  db: Firestore,
  input: Scope & { amountCents: number; method: PaymentMethod; reference?: string | null },
): Promise<{ paidCents: number }> {
  const ref = quotationRefs(db, input.workspaceId).quotation(input.quotationId);
  const header = (await ref.get()).data();
  if (header?.status === "approved" && text(header.saleId)) {
    return addSalePayment(db, { ...input, saleId: String(header.saleId) });
  }
  return db.runTransaction(async (transaction) => {
    const data = await readQuotation(transaction, ref);
    if (data.status !== "sent") {
      throw new InventoryError(409, "Sólo se abona a una cotización emitida o aprobada");
    }
    const balance = num(data.totalCents) - num(data.paidCents);
    if (input.amountCents < 1 || input.amountCents > balance) {
      throw new InventoryError(409, "El pago no puede pasar de lo que falta", {
        balanceCents: Math.max(0, balance),
      });
    }
    const now = serverNow();
    const paidCents = num(data.paidCents) + input.amountCents;
    transaction.update(ref, {
      paidCents,
      payments: [
        ...asPayments(data.payments),
        {
          at: now,
          amountCents: input.amountCents,
          method: input.method,
          byName: input.actorName,
          reference: input.reference ?? null,
        },
      ],
      updatedAt: now,
    });
    return { paidCents };
  });
}

// ------------------------------------------------------------------------------ aprobar

export type ApproveQuotationInput = Scope & {
  /** Series elegidas por línea de producto serializado. */
  units: Record<string, string[]>;
  /**
   * Aprobar para entregar su ticket: la vigencia debe seguir y lo que va por cantidad debe
   * alcanzar (no se entrega lo que no hay). Sin esto, avisa y sigue como siempre.
   */
  deliverTicket?: boolean;
};

/**
 * Aprobar (D-8.3): crea la venta `quotation` en la misma transacción (descuenta inventario,
 * consignación, costo) con las líneas, el descuento y los anticipos de la cotización. Los
 * serializados piden sus series; lo que va por cantidad avisa y deja seguir aunque no alcance.
 */
export async function approveQuotation(
  db: Firestore,
  input: ApproveQuotationInput,
): Promise<{ saleId: string; folio: string; warnings: string[] }> {
  const ref = quotationRefs(db, input.workspaceId).quotation(input.quotationId);
  const snapshot = await ref.get();
  const data = snapshot.data();
  if (!snapshot.exists || !data) throw new InventoryError(404, "La cotización no existe");
  if (data.status !== "sent") throw new InventoryError(409, "Sólo se aprueba una emitida");
  const ticketId = text(data.ticketId ?? null);
  const deliver = input.deliverTicket === true;
  if (deliver && !ticketId) throw new InventoryError(400, "Esta cotización no viene de un ticket");
  if (deliver && num(data.validUntil) > 0 && serverNow() > num(data.validUntil)) {
    throw new InventoryError(
      409,
      "La cotización ya venció: descongélala para ajustarla y vuelve a emitirla",
    );
  }
  const ticket = ticketId ? ticketRef(db, input.workspaceId, ticketId) : null;
  // El ticket se liga a la venta al aprobar ("Ver venta"). Si se canceló o ya no existe, la
  // cotización se aprueba igual sin él, salvo que se esté entregando.
  let linkTicketToSale = false;
  const version = num(data.updatedAt);
  const lines = asLines(data.lines);
  const saleLines: SaleLineInput[] = lines
    .filter((line) => line.kind === "product" && line.productId && line.condition)
    .map((line) => {
      const unitIds = line.serialized ? (input.units[line.lineId] ?? []) : [];
      if (line.serialized && unitIds.length !== line.qty) {
        throw new InventoryError(
          400,
          `Elige ${line.qty} serie${line.qty === 1 ? "" : "s"} de “${line.description}”`,
        );
      }
      return {
        productId: String(line.productId),
        condition: line.condition as SaleLineInput["condition"],
        qty: line.qty,
        unitIds,
        unitPriceCents: line.unitPriceCents,
      };
    });

  return createSale(
    db,
    {
      workspaceId: input.workspaceId,
      actorUid: input.actorUid,
      actorName: input.actorName,
      sale: {
        locationId: String(data.locationId),
        origin: "normal",
        customerId: text(data.customerId),
        lines: saleLines,
        paidCents: 0,
        method: "cash",
        reference: null,
        notes: [`Cotización ${String(data.folio)}`, text(data.notes)].filter(Boolean).join(" · "),
      },
    },
    {
      quotationId: input.quotationId,
      extraLines: lines
        .filter((line) => line.kind === "free")
        .map((line) => ({
          lineId: line.lineId,
          description: line.description,
          qty: line.qty,
          unitPriceCents: line.unitPriceCents,
          // El concepto "Envío" de una cotización es envío (Fase 18.4, D-P11): ingreso aparte.
          kind: isShippingConcept(line.description) ? ("shipping" as const) : null,
        })),
      discountCents: num(data.discountCents),
      discountReason: text(data.discountReason),
      payments: asPayments(data.payments),
      strictStock: deliver,
      read: async (transaction) => {
        const fresh = await readQuotation(transaction, ref);
        if (fresh.status !== "sent" || num(fresh.updatedAt) !== version) {
          throw new InventoryError(409, "La cotización cambió mientras la aprobabas: revisa");
        }
        if (!ticket) return;
        if (deliver) {
          await readLinkableTicket(
            transaction,
            ticket,
            String(data.locationId),
            "saleId",
            input.quotationId,
          );
          linkTicketToSale = true;
          return;
        }
        const current = (await transaction.get(ticket)).data();
        if (!current || current.status === "cancelled") return;
        if (current.saleId) throw new InventoryError(409, "Ese ticket ya tiene su venta");
        linkTicketToSale = true;
      },
      write: (transaction, sale) => {
        transaction.update(ref, {
          status: "approved",
          saleId: sale.saleId,
          saleFolio: sale.folio,
          approvedAt: sale.now,
          approvedByName: input.actorName,
          updatedAt: sale.now,
        });
        if (ticket && linkTicketToSale) {
          linkTicket(
            transaction,
            ticket,
            "saleId",
            sale.saleId,
            deliver ? { now: sale.now, byName: input.actorName } : null,
          );
        }
      },
    },
  );
}

/** "Envío", "envio", "ENVÍO ": el concepto libre que la cotización usa para el envío. */
function isShippingConcept(description: string): boolean {
  return (
    description
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "") === "envio"
  );
}
