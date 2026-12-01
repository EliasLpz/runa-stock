import "server-only";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import {
  emailBaseUrl,
  emailBrandFromWorkspace,
  sendWorkspaceEmail,
  type SendEmailResult,
} from "@/shared/api/email/server";
import { logger } from "@/shared/lib/logger";
import { ticketCustomerEmail, type TicketEmailKind } from "../lib/customer-email";
import { ticketLineSchema } from "../model/schema";

/** Un correo sólo sale si el hecho es reciente: la ruta pública no despierta pedidos viejos. */
const FRESHNESS_MS = 10 * 60 * 1000;

function millis(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (value instanceof Timestamp) return value.toMillis();
  return null;
}

function isFresh(value: unknown, now: number): boolean {
  const at = millis(value);
  return at !== null && now - at <= FRESHNESS_MS && at - now <= 60_000;
}

/** Estado que tiene que tener el ticket para cada correo, y qué fecha dice que es reciente. */
const EXPECTED: Record<TicketEmailKind, { status: string; clock: "createdAt" | "updatedAt" }> = {
  received: { status: "new", clock: "createdAt" },
  ready: { status: "ready", clock: "updatedAt" },
  cancelled: { status: "cancelled", clock: "updatedAt" },
};

/** "listo" para "ready": el id de la bitácora se lee en la consola de Firestore. */
const LOG_KIND: Record<TicketEmailKind, string> = {
  received: "recibido",
  ready: "listo",
  cancelled: "cancelado",
};

/**
 * Manda al cliente el correo de su pedido (fase 2, F2-7) si dejó correo. Como `pushLog`, no confía
 * en quien lo pide: lee el ticket, exige que esté en el estado del correo y que el cambio sea
 * reciente, y lo manda **una sola vez** por pedido y momento (`emailLog/ticket-{momento}__{id}`).
 * Lo peor que se logra llamándolo a mano es que salga el correo que de todos modos tenía que salir.
 *
 * Nunca lanza.
 */
export async function sendTicketCustomerEmail(
  db: Firestore,
  workspaceId: string,
  ticketId: string,
  kind: TicketEmailKind,
  now = Date.now(),
): Promise<SendEmailResult | null> {
  try {
    const workspaceRef = db.collection("workspaces").doc(workspaceId);
    const ticket = (await workspaceRef.collection("tickets").doc(ticketId).get()).data();
    const email = typeof ticket?.customerEmail === "string" ? ticket.customerEmail : null;
    if (!ticket || !email) return null;
    const expected = EXPECTED[kind];
    if (ticket.status !== expected.status || !isFresh(ticket[expected.clock], now)) return null;

    const locationId = String(ticket.locationId ?? "main");
    const [workspace, storefront, settings, locationContact] = await Promise.all([
      workspaceRef.get(),
      db.collection("storefronts").doc(`${workspaceId}__${locationId}`).get(),
      workspaceRef.collection("pdfSettings").doc("main").get(),
      // Contacto del punto que atiende (1.1.6): si tiene correo, la respuesta le llega a él.
      locationId !== "main" ? workspaceRef.collection("pdfSettings").doc(locationId).get() : null,
    ]);
    if (workspace.data()?.status !== "active") return null;
    const slug = String(workspace.data()?.username ?? "");
    const storeTitle =
      String(storefront.data()?.title ?? "") || String(workspace.data()?.name ?? "") || "La tienda";
    const whatsapp =
      typeof storefront.data()?.whatsapp === "string" ? storefront.data()?.whatsapp : null;
    // El correo de contacto es el que sale en sus PDF (ya es público): el del punto si lo tiene,
    // si no el de la bodega.
    const contactEmail = (data: Record<string, unknown> | undefined) =>
      typeof data?.email === "string" && data.email.trim() ? data.email.trim() : null;
    const replyTo = contactEmail(locationContact?.data()) ?? contactEmail(settings.data());
    const lines = Array.isArray(ticket.lines)
      ? ticket.lines.flatMap((line: unknown) => {
          const parsed = ticketLineSchema.safeParse(line);
          return parsed.success ? [parsed.data] : [];
        })
      : [];

    const message = ticketCustomerEmail({
      kind,
      ticketId,
      storeTitle,
      customerName: String(ticket.customerName ?? ""),
      lines,
      totalCents: Number(ticket.totalCents) || 0,
      note: typeof ticket.note === "string" ? ticket.note : null,
      trackingUrl: `${emailBaseUrl()}/${slug}/pedido/${ticketId}`,
      whatsapp,
      brand: emailBrandFromWorkspace(workspace.data(), storeTitle),
      delivery:
        ticket.fulfillment?.method === "delivery"
          ? {
              feeCents:
                typeof ticket.fulfillment.feeCents === "number"
                  ? ticket.fulfillment.feeCents
                  : null,
            }
          : null,
      online:
        typeof ticket.orderIntentId === "string"
          ? ticket.payment?.status === "pending"
            ? "awaiting"
            : ticket.payment
              ? "paid"
              : null
          : null,
    });
    return await sendWorkspaceEmail(db, {
      workspaceId,
      template: `ticket-${LOG_KIND[kind]}`,
      logId: `ticket-${LOG_KIND[kind]}__${ticketId}`,
      actorUid: null,
      to: email,
      fromName: `${storeTitle} vía Runa Stock`,
      replyTo,
      idempotencyKey: `ticket-${kind}-${workspaceId}-${ticketId}`,
      tags: { template: `ticket-${LOG_KIND[kind]}` },
      ...message,
      now,
    });
  } catch (error) {
    logger.serverError("sendTicketCustomerEmail", error, { workspaceId, ticketId, kind });
    return null;
  }
}
