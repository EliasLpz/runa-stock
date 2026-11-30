import "server-only";
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import { InventoryError } from "@/entities/inventory/server";

/** Punto de entrada **sólo de servidor** de los tickets (FIX-2018). */
export function ticketRef(db: Firestore, workspaceId: string, ticketId: string) {
  return db.collection("workspaces").doc(workspaceId).collection("tickets").doc(ticketId);
}

/**
 * Lee (dentro de la transacción, en la fase de lecturas) el ticket que se va a ligar a una venta
 * o a una cotización (D-12.3): de la misma ubicación, no cancelado y sin ligar todavía.
 */
export async function readLinkableTicket(
  transaction: Transaction,
  ref: DocumentReference,
  locationId: string,
  field: "saleId" | "quotationId",
): Promise<void> {
  const snapshot = await transaction.get(ref);
  const ticket = snapshot.data();
  if (!snapshot.exists || !ticket) throw new InventoryError(404, "El ticket no existe");
  if (ticket.locationId !== locationId) {
    throw new InventoryError(400, "El ticket es de otra ubicación");
  }
  if (ticket.status === "cancelled") throw new InventoryError(409, "El ticket está cancelado");
  if (ticket[field]) {
    throw new InventoryError(
      409,
      field === "saleId" ? "Ese ticket ya tiene su venta" : "Ese ticket ya tiene su cotización",
    );
  }
}

export function linkTicket(
  transaction: Transaction,
  ref: DocumentReference,
  field: "saleId" | "quotationId",
  value: string,
): void {
  transaction.update(ref, { [field]: value });
}
