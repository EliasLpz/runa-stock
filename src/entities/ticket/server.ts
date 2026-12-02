import "server-only";
import type {
  DocumentData,
  DocumentReference,
  Firestore,
  Transaction,
} from "firebase-admin/firestore";
import { InventoryError } from "@/entities/inventory/server";
import { serverNow } from "@/shared/lib/server-clock";
import { ticketCode } from "./model/schema";

/** Punto de entrada **sólo de servidor** de los tickets (FIX-2018). */
export { sendTicketCustomerEmail } from "./api/customer-email.server";
export { ticketCustomerEmail, TICKET_EMAIL_KINDS } from "./lib/customer-email";
export type { TicketEmailInput, TicketEmailKind } from "./lib/customer-email";
export function ticketRef(db: Firestore, workspaceId: string, ticketId: string) {
  return db.collection("workspaces").doc(workspaceId).collection("tickets").doc(ticketId);
}

/**
 * Lee (dentro de la transacción, en la fase de lecturas) el ticket que se va a ligar a una venta
 * o a una cotización (D-12.3): de la misma ubicación, no cancelado y sin ligar todavía.
 *
 * **Un solo camino por ticket**: el que ya va con cotización no se vende directo (la venta sale al
 * aprobarla, `viaQuotation`) y el que ya tiene venta no se cotiza. Así nunca se descuenta dos veces.
 */
export async function readLinkableTicket(
  transaction: Transaction,
  ref: DocumentReference,
  locationId: string,
  field: "saleId" | "quotationId",
  viaQuotation: string | null = null,
): Promise<DocumentData> {
  const snapshot = await transaction.get(ref);
  const ticket = snapshot.data();
  if (!snapshot.exists || !ticket) throw new InventoryError(404, "El ticket no existe");
  if (ticket.locationId !== locationId) {
    throw new InventoryError(400, "El ticket es de otra ubicación");
  }
  if (ticket.status === "cancelled") throw new InventoryError(409, "El ticket está cancelado");
  // Cobrado al pedir y con el pago en camino (OXXO, Fase 18.5): la venta la hace el servidor
  // al aprobarse; si el equipo la hiciera, se descontaría dos veces.
  const payment = ticket.payment as DocumentData | null | undefined;
  if (typeof ticket.orderIntentId === "string" && !ticket.saleId && payment?.status === "pending") {
    throw new InventoryError(409, "Este pedido espera su pago en línea: se vende solo al pagarse");
  }
  if (ticket[field]) {
    throw new InventoryError(
      409,
      field === "saleId" ? "Ese ticket ya tiene su venta" : "Ese ticket ya tiene su cotización",
    );
  }
  if (field === "quotationId" && ticket.saleId) {
    throw new InventoryError(409, "Ese ticket ya tiene su venta");
  }
  if (field === "saleId" && ticket.quotationId && ticket.quotationId !== viaQuotation) {
    throw new InventoryError(
      409,
      "Ese ticket va con su cotización: apruébala y de ahí sale la venta",
    );
  }
  return ticket;
}

/**
 * Liga el ticket a su venta o a su cotización. Con `deliver`, además lo entrega: entregar un ticket
 * exige su venta (también en reglas), y quien descuenta el inventario es esa venta.
 */
export function linkTicket(
  transaction: Transaction,
  ref: DocumentReference,
  field: "saleId" | "quotationId",
  value: string,
  deliver: { now: number; byName: string | null } | null = null,
): void {
  transaction.update(ref, {
    [field]: value,
    ...(deliver
      ? { status: "delivered", updatedAt: deliver.now, updatedByName: deliver.byName }
      : {}),
  });
}

/**
 * Cancelar un ticket (lo terminal no se mueve). El que tiene venta no se cancela: primero se cancela
 * la venta. Si va con una cotización que no se aprobó, se rechaza junto con él, para que nadie la
 * apruebe después y descuente por un pedido que ya no existe.
 */
export async function cancelTicket(
  db: Firestore,
  input: { workspaceId: string; ticketId: string; actorName: string | null },
): Promise<{ status: "cancelled"; quotationRejected: boolean }> {
  const ref = ticketRef(db, input.workspaceId, input.ticketId);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const ticket = snapshot.data();
    if (!snapshot.exists || !ticket) throw new InventoryError(404, "El ticket no existe");
    if (ticket.status === "delivered" || ticket.status === "cancelled") {
      throw new InventoryError(409, "Ese ticket ya está cerrado");
    }
    if (ticket.saleId) {
      throw new InventoryError(409, "Ese ticket tiene su venta: cancela la venta primero");
    }
    const quotationId = typeof ticket.quotationId === "string" ? ticket.quotationId : null;
    const quotationRef = quotationId
      ? db.collection("workspaces").doc(input.workspaceId).collection("quotations").doc(quotationId)
      : null;
    const quotation = quotationRef ? (await transaction.get(quotationRef)).data() : undefined;
    if (quotation?.status === "approved") {
      throw new InventoryError(409, "Su cotización ya se aprobó: cancela esa venta primero");
    }

    const now = serverNow();
    const pending = quotation?.status === "draft" || quotation?.status === "sent";
    if (quotationRef && pending) {
      transaction.update(quotationRef, {
        status: "rejected",
        rejectedAt: now,
        rejectedByName: input.actorName,
        rejectReason: `Se canceló el ticket ${ticketCode(input.ticketId)}`,
        updatedAt: now,
      });
    }
    transaction.update(ref, {
      status: "cancelled",
      updatedAt: now,
      updatedByName: input.actorName,
    });
    return { status: "cancelled" as const, quotationRejected: pending };
  });
}
