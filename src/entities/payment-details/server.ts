import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { MAIN_LOCATION_ID } from "@/entities/location";
import type { WorkspaceActor } from "@/entities/member/server";
import { canEditPaymentDetails } from "./model/access";
import {
  parsePaymentDetails,
  type LinkedCharge,
  type LinkedCheckout,
  type PaymentDetails,
  type PaymentDetailsInput,
} from "./model/schema";

/** Punto de entrada **sólo de servidor** de los datos de pago (FIX-2018): Admin SDK. */
export { paymentDetailsInputSchema } from "./model/schema";

/**
 * Rol propio del actor en la ubicación: a diferencia de `roleAtLocation`, el super admin no es
 * admin en las bodegas ajenas y el dueño no cuenta como admin de un punto (D-P3).
 */
export function canActorEditPaymentDetails(actor: WorkspaceActor, locationId: string): boolean {
  const suspended = actor.suspendedLocations.includes(locationId);
  const role = actor.isOwner ? "admin" : suspended ? null : (actor.access[locationId] ?? null);
  return canEditPaymentDetails({ locationId, isOwner: actor.isOwner, role });
}

function workspaceRef(db: Firestore, workspaceId: string) {
  return db.collection("workspaces").doc(workspaceId);
}

export async function locationExists(
  db: Firestore,
  workspaceId: string,
  locationId: string,
): Promise<boolean> {
  if (locationId === MAIN_LOCATION_ID) return true;
  const branch = await workspaceRef(db, workspaceId).collection("branches").doc(locationId).get();
  return branch.exists && !branch.data()?.archivedAt;
}

/**
 * Guarda los datos de una ubicación y su espejo "sí/no" (`paymentStatus`) en un lote. El espejo
 * es lo único que ve el dueño en un punto ajeno (D-17.3, D-P7).
 */
export async function savePaymentDetails(
  db: Firestore,
  input: {
    workspaceId: string;
    locationId: string;
    details: PaymentDetailsInput;
    actorName: string | null;
  },
): Promise<{ enabled: boolean }> {
  const root = workspaceRef(db, input.workspaceId);
  const now = Date.now();
  const { details } = input;
  const enabled = details.enabled;
  const batch = db.batch();
  batch.set(root.collection("paymentDetails").doc(input.locationId), {
    enabled,
    holder: details.holder,
    bank: details.bank,
    clabe: details.clabe,
    cardNumber: details.cardNumber,
    payLinkUrl: details.payLinkUrl,
    instructions: details.instructions,
    updatedAt: now,
    updatedByName: input.actorName ? input.actorName.slice(0, 80) : null,
  });
  // `merge`: el mismo espejo lleva el "cobra en línea" de la Fase 18, que no se toca aquí.
  batch.set(
    root.collection("paymentStatus").doc(input.locationId),
    { enabled, updatedAt: now },
    { merge: true },
  );
  await batch.commit();
  return { enabled };
}

export async function loadPaymentDetails(
  db: Firestore,
  workspaceId: string,
  locationId: string,
): Promise<PaymentDetails | null> {
  const snapshot = await workspaceRef(db, workspaceId)
    .collection("paymentDetails")
    .doc(locationId)
    .get();
  return parsePaymentDetails(locationId, snapshot.data());
}

function cents(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : 0;
}

/** Sólo lo que el cliente necesita del enlace de cobro (Fase 18); nada del intento. */
function linkedCheckout(value: unknown): LinkedCheckout | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  if (typeof data.url !== "string" || !/^https?:\/\//.test(data.url)) return null;
  const expiresAt = cents(data.expiresAt);
  const amountCents = cents(data.amountCents);
  if (!expiresAt || amountCents <= 0) return null;
  const provider = typeof data.provider === "string" ? data.provider : "";
  return { provider, url: data.url, amountCents, expiresAt };
}

/**
 * La venta o cotización ligada al ticket, para el seguimiento (D-17.4). Una cotización aprobada
 * ya tiene su venta: manda la venta (los abonos se asientan ahí).
 */
export async function loadLinkedCharge(
  db: Firestore,
  workspaceId: string,
  ticket: { saleId?: string | null; quotationId?: string | null },
): Promise<LinkedCharge | null> {
  const root = workspaceRef(db, workspaceId);
  let saleId = ticket.saleId ?? null;
  // Aprobada, el enlace nuevo vive en la venta; si no hay, el que quedó en la cotización.
  let quotationCheckout: LinkedCheckout | null = null;
  if (!saleId && ticket.quotationId) {
    const quotation = (await root.collection("quotations").doc(ticket.quotationId).get()).data();
    if (!quotation) return null;
    quotationCheckout = linkedCheckout(quotation.onlineCheckout);
    if (typeof quotation.saleId === "string" && quotation.saleId) {
      saleId = quotation.saleId;
    } else {
      const status = quotation.status;
      if (status !== "draft" && status !== "sent" && status !== "approved" && status !== "rejected")
        return null;
      return {
        kind: "quotation",
        status,
        totalCents: cents(quotation.totalCents),
        paidCents: cents(quotation.paidCents),
        checkout: quotationCheckout,
      };
    }
  }
  if (!saleId) return null;
  const sale = (await root.collection("sales").doc(saleId).get()).data();
  if (!sale) return null;
  return {
    kind: "sale",
    status: sale.status === "cancelled" ? "cancelled" : "completed",
    totalCents: cents(sale.totalCents),
    paidCents: cents(sale.paidCents),
    checkout: linkedCheckout(sale.onlineCheckout) ?? quotationCheckout,
  };
}
