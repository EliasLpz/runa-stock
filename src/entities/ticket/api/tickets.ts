import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
} from "firebase/firestore";
import { authedFetch } from "@/shared/api/authed-fetch";
import { firestore } from "@/shared/api/firebase";
import {
  ticketSchema,
  ticketTotalCents,
  type Ticket,
  type TicketInput,
  type TicketLine,
  type TicketStatus,
} from "../model/schema";

export const TICKETS_PAGE_SIZE = 200;

function ticketsRef(workspaceId: string) {
  return collection(firestore, "workspaces", workspaceId, "tickets");
}

function millis(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "toMillis" in value) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}

export function parseTicket(id: string, data: DocumentData | undefined): Ticket | null {
  if (!data) return null;
  const parsed = ticketSchema.safeParse({
    ...data,
    id,
    createdAt: millis(data.createdAt) ?? 0,
    updatedAt: millis(data.updatedAt),
  });
  return parsed.success ? parsed.data : null;
}

/**
 * Alta anónima desde la tienda (D-12.2): sin cuenta; las reglas validan forma, tienda abierta y
 * `createdAt == request.time`. Devuelve el id (la llave del seguimiento).
 */
export async function createTicket(
  workspaceId: string,
  locationId: string,
  input: TicketInput,
  lines: TicketLine[],
): Promise<string> {
  const ref = await addDoc(ticketsRef(workspaceId), {
    storefrontId: `${workspaceId}__${locationId}`,
    locationId,
    status: "new",
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    // Sólo si lo dejó: las reglas aceptan el campo opcional y los tickets de antes no lo traen.
    ...(input.customerEmail ? { customerEmail: input.customerEmail } : {}),
    // Fase 20 (D-20.9): sólo si aceptó; los tickets de antes no lo traen.
    ...(input.whatsappOptIn ? { whatsappOptIn: true } : {}),
    note: input.note,
    lines,
    totalCents: ticketTotalCents(lines),
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/** Tickets de una ubicación, o de todas (`locationId` null: la bodega principal ve todos). */
export function subscribeTickets(
  workspaceId: string,
  locationId: string | null,
  onChange: (tickets: Ticket[]) => void,
  onError: (error: Error) => void,
): () => void {
  const base = ticketsRef(workspaceId);
  return onSnapshot(
    locationId
      ? query(
          base,
          where("locationId", "==", locationId),
          orderBy("createdAt", "desc"),
          limit(TICKETS_PAGE_SIZE),
        )
      : query(base, orderBy("createdAt", "desc"), limit(TICKETS_PAGE_SIZE)),
    (snapshot) =>
      onChange(
        snapshot.docs
          .map((document) => parseTicket(document.id, document.data()))
          .filter((ticket): ticket is Ticket => ticket !== null),
      ),
    onError,
  );
}

/**
 * Cuántos tickets esperan (estado "Nuevo") para el aviso del menú (Ajustes 9). Sólo igualdades, así
 * que no pide índice compuesto; un punto filtra por su ubicación (las reglas lo exigen).
 */
export function subscribeNewTicketCount(
  workspaceId: string,
  locationId: string | null,
  onChange: (count: number) => void,
  onError: (error: Error) => void,
): () => void {
  const base = ticketsRef(workspaceId);
  return onSnapshot(
    locationId
      ? query(
          base,
          where("locationId", "==", locationId),
          where("status", "==", "new"),
          limit(TICKETS_PAGE_SIZE),
        )
      : query(base, where("status", "==", "new"), limit(TICKETS_PAGE_SIZE)),
    (snapshot) => onChange(snapshot.size),
    onError,
  );
}

export function subscribeTicket(
  workspaceId: string,
  ticketId: string,
  onChange: (ticket: Ticket | null) => void,
  onError: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(ticketsRef(workspaceId), ticketId),
    (snapshot) => onChange(parseTicket(snapshot.id, snapshot.data())),
    onError,
  );
}

/** Mover en el tablero (las reglas bloquean los terminales y los campos que no son del equipo). */
export function moveTicket(
  workspaceId: string,
  ticketId: string,
  status: TicketStatus,
  byName: string | null,
): Promise<void> {
  return updateDoc(doc(ticketsRef(workspaceId), ticketId), {
    status,
    updatedAt: serverTimestamp(),
    updatedByName: byName,
  });
}

/** "Paquetería y guía" de un envío (Fase 18.4): la anota quien vende; vacío la borra. */
export function setTicketTracking(
  workspaceId: string,
  ticketId: string,
  tracking: string | null,
  byName: string | null,
): Promise<void> {
  return updateDoc(doc(ticketsRef(workspaceId), ticketId), {
    shippingTracking: tracking?.trim() ? tracking.trim().slice(0, 120) : null,
    updatedAt: serverTimestamp(),
    updatedByName: byName,
  });
}

/**
 * Cancela por el servidor un ticket que va con cotización: la rechaza en la misma transacción
 * (las reglas no dejan cancelarlo desde el tablero).
 */
export function cancelTicketWithQuotation(workspaceId: string, ticketId: string) {
  return authedFetch<{ status: "cancelled"; quotationRejected: boolean }>(
    `/api/tickets/${encodeURIComponent(ticketId)}/cancel`,
    { method: "POST", body: JSON.stringify({ workspaceId }) },
  );
}
