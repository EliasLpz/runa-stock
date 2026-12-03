import "server-only";
import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { parseBlockedModules } from "@/entities/module-access/server";
import type { AppModule } from "@/entities/team/model/permissions";
import { getAdminMessaging } from "@/shared/api/firebase-admin";
import { formatCents } from "@/shared/lib/format";
import { logger } from "@/shared/lib/logger";
import {
  pickRecipients,
  type PushEvent,
  type PushMember,
  type PushTarget,
} from "./model/recipients";

/**
 * Punto de entrada **sólo de servidor** de las notificaciones push (Ajustes 3, patrón de Runa
 * Forge). Se manda con FCM a los dispositivos guardados en `users/{uid}.pushTokens`.
 *
 * Falla en silencio a propósito: un teléfono sin permiso o un token vencido nunca tumba una venta,
 * una asignación ni un pedido. Cada aviso se registra en `workspaces/{wid}/pushLog/{evento}` antes
 * de mandarse: así un mismo hecho se avisa una sola vez aunque la ruta se llame dos veces, y la
 * ruta pública de avisos no sirve para mandar spam.
 */
export { addPushToken, MAX_PUSH_TOKENS } from "./model/recipients";

const STALE_TOKEN_ERRORS = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

/** Un aviso sólo sale si el hecho es reciente: la ruta pública no despierta pedidos viejos. */
export const PUSH_FRESHNESS_MS = 10 * 60 * 1000;

export function toMillis(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (value instanceof Timestamp) return value.toMillis();
  return null;
}

export function isFresh(value: unknown, now = Date.now()): boolean {
  const millis = toMillis(value);
  return millis !== null && now - millis <= PUSH_FRESHNESS_MS && millis - now <= 60_000;
}

type Payload = { title: string; body: string; path: string };

/** Fase 19: de qué módulo es cada aviso. Quien lo tiene apagado en su cuenta no lo recibe (no
 * podría abrir la pantalla a la que lleva). `null`: el cobro en línea puede ser de una venta o de
 * una cotización y va igual. */
const EVENT_MODULE: Record<PushEvent, AppModule | null> = {
  ticket: "tickets",
  request: "requests",
  "request-answered": "requests",
  "transfer-sent": "locationInventory",
  "quotation-approved": "quotations",
  "online-payment": null,
  "low-stock": null,
};

/** Fase 24 (D-24.6): avisos que cada persona puede apagar en `users/{uid}.alertPrefs`. */
const EVENT_PREF: Partial<Record<PushEvent, string>> = { "low-stock": "lowStockPush" };

async function sendToWorkspace(
  db: Firestore,
  input: {
    workspaceId: string;
    event: PushEvent;
    eventId: string;
    targets: PushTarget[];
    extraUids?: string[];
    actorUid?: string | null;
    build: (slug: string) => Payload;
  },
): Promise<number> {
  const workspaceRef = db.collection("workspaces").doc(input.workspaceId);
  try {
    const messaging = getAdminMessaging();
    if (!messaging) return 0;
    // Primero el registro: si ya existe, ese hecho ya se avisó.
    try {
      await workspaceRef
        .collection("pushLog")
        .doc(`${input.event}__${input.eventId}`)
        .create({ event: input.event, createdAt: Date.now() });
    } catch {
      return 0;
    }
    const [workspace, members] = await Promise.all([
      workspaceRef.get(),
      workspaceRef.collection("members").get(),
    ]);
    if (workspace.data()?.status !== "active") return 0;
    const recipients = pickRecipients({
      ownerUid: String(workspace.data()?.ownerId ?? input.workspaceId),
      members: members.docs.map((doc) => ({ ...(doc.data() as PushMember), uid: doc.id })),
      targets: input.targets,
      extraUids: input.extraUids,
      actorUid: input.actorUid,
    });
    if (recipients.length === 0) return 0;

    const users = await Promise.all(recipients.map((uid) => db.collection("users").doc(uid).get()));
    const eventModule = EVENT_MODULE[input.event];
    const pref = EVENT_PREF[input.event];
    const addressed = users.flatMap((user) => {
      if (eventModule && parseBlockedModules(user.data()?.blockedModules).includes(eventModule)) {
        return [];
      }
      const prefs = user.data()?.alertPrefs as Record<string, unknown> | undefined;
      if (pref && prefs?.[pref] === false) return [];
      const tokens = user.data()?.pushTokens;
      return Array.isArray(tokens)
        ? tokens
            .filter((token): token is string => typeof token === "string")
            .map((token) => ({ token, ref: user.ref }))
        : [];
    });
    if (addressed.length === 0) return 0;

    const payload = input.build(String(workspace.data()?.username ?? ""));
    const url = payload.path;
    const response = await messaging.sendEachForMulticast({
      tokens: addressed.map((entry) => entry.token),
      data: { title: payload.title, body: payload.body, url, tag: input.eventId },
      webpush: { fcmOptions: { link: url } },
    });

    // Los tokens que FCM ya no reconoce se quitan de su dueño.
    const stale = new Map<string, { ref: (typeof addressed)[number]["ref"]; tokens: string[] }>();
    response.responses.forEach((result, index) => {
      const entry = addressed[index];
      if (!entry || result.success || !STALE_TOKEN_ERRORS.has(result.error?.code ?? "")) return;
      const current = stale.get(entry.ref.path) ?? { ref: entry.ref, tokens: [] };
      current.tokens.push(entry.token);
      stale.set(entry.ref.path, current);
    });
    await Promise.all(
      [...stale.values()].map(({ ref, tokens }) =>
        ref.update({ pushTokens: FieldValue.arrayRemove(...tokens) }),
      ),
    );
    return response.successCount;
  } catch (error) {
    logger.ignored("push.sendToWorkspace", error, "un aviso push nunca tumba la operación");
    return 0;
  }
}

async function locationName(db: Firestore, workspaceId: string, locationId: string) {
  if (locationId === MAIN_LOCATION_ID) return "la bodega principal";
  const branch = await db
    .collection("workspaces")
    .doc(workspaceId)
    .collection("branches")
    .doc(locationId)
    .get();
  return String(branch.data()?.name ?? "un punto");
}

function pieces(lines: unknown): number {
  return Array.isArray(lines)
    ? lines.reduce((sum, line) => sum + (Number((line as { qty?: unknown }).qty) || 0), 0)
    : 0;
}

/** Pedido nuevo en la tienda en línea: admin y ventas de esa ubicación. */
async function notifyTicketCreatedUnsafe(db: Firestore, workspaceId: string, ticketId: string) {
  const ticket = (
    await db.collection("workspaces").doc(workspaceId).collection("tickets").doc(ticketId).get()
  ).data();
  if (!ticket || !isFresh(ticket.createdAt) || ticket.status !== "new") return 0;
  const locationId = String(ticket.locationId ?? MAIN_LOCATION_ID);
  const where = await locationName(db, workspaceId, locationId);
  const count = pieces(ticket.lines);
  return sendToWorkspace(db, {
    workspaceId,
    event: "ticket",
    eventId: ticketId,
    targets: [{ locationId, roles: ["admin", "ventas"] }],
    build: (slug) => ({
      title: "Pedido nuevo en la tienda",
      body: `${String(ticket.customerName ?? "Un cliente")} · ${count} pieza${count === 1 ? "" : "s"} · ${formatCents(Number(ticket.totalCents) || 0)} · ${where}`,
      path: `/${slug}/tickets`,
    }),
  });
}

/** Solicitud nueva de un punto: admin y ventas de la principal (quienes surten). */
async function notifyRequestCreatedUnsafe(db: Firestore, workspaceId: string, requestId: string) {
  const request = (
    await db
      .collection("workspaces")
      .doc(workspaceId)
      .collection("branchRequests")
      .doc(requestId)
      .get()
  ).data();
  if (!request || !isFresh(request.createdAt) || request.status !== "open") return 0;
  const count = pieces(request.lines);
  return sendToWorkspace(db, {
    workspaceId,
    event: "request",
    eventId: requestId,
    targets: [{ locationId: MAIN_LOCATION_ID, roles: ["admin", "ventas"] }],
    actorUid: String(request.createdBy ?? ""),
    build: (slug) => ({
      title: `Solicitud de ${String(request.branchName ?? "un punto")}`,
      body:
        request.type === "restock"
          ? `Pide ${count} pieza${count === 1 ? "" : "s"}${request.createdByName ? ` · ${String(request.createdByName)}` : ""}`
          : String(request.text ?? "Tiene una pregunta").slice(0, 140),
      path: `/${slug}/solicitudes`,
    }),
  });
}

/** Respuesta a una solicitud: quien la hizo y el admin del punto. */
async function notifyRequestAnsweredUnsafe(
  db: Firestore,
  workspaceId: string,
  requestId: string,
  actorUid: string | null,
) {
  const request = (
    await db
      .collection("workspaces")
      .doc(workspaceId)
      .collection("branchRequests")
      .doc(requestId)
      .get()
  ).data();
  if (!request || !isFresh(request.answeredAt)) return 0;
  if (request.status !== "answered" && request.status !== "declined") return 0;
  const declined = request.status === "declined";
  return sendToWorkspace(db, {
    workspaceId,
    event: "request-answered",
    eventId: requestId,
    targets: [{ locationId: String(request.branchId ?? ""), roles: ["admin"] }],
    extraUids: request.createdBy ? [String(request.createdBy)] : [],
    actorUid,
    build: (slug) => ({
      title: declined ? "Tu solicitud no se surte" : "Respondieron tu solicitud",
      body: String(request.answer ?? "").slice(0, 140) || "Ábrela para ver la respuesta.",
      path: `/${slug}/solicitudes`,
    }),
  });
}

/** Asignación en camino: admin y operaciones del punto, que son quienes la reciben. */
async function notifyTransferSentUnsafe(
  db: Firestore,
  workspaceId: string,
  transferId: string,
  actorUid: string,
) {
  const transfer = (
    await db.collection("workspaces").doc(workspaceId).collection("transfers").doc(transferId).get()
  ).data();
  if (!transfer || transfer.status !== "sent") return 0;
  const count = pieces(transfer.lines);
  return sendToWorkspace(db, {
    workspaceId,
    event: "transfer-sent",
    eventId: transferId,
    targets: [{ locationId: String(transfer.toLocationId), roles: ["admin", "operaciones"] }],
    actorUid,
    build: (slug) => ({
      title: `Asignación ${String(transfer.folio)} en camino`,
      body: `${count} pieza${count === 1 ? "" : "s"} para ${String(transfer.toLocationName ?? "tu punto")}. Revísala y recíbela en Existencias.`,
      path: `/${slug}/asignaciones/${transferId}`,
    }),
  });
}

/** Cotización aprobada: el admin de la principal y el de esa ubicación. */
async function notifyQuotationApprovedUnsafe(
  db: Firestore,
  workspaceId: string,
  quotationId: string,
  actorUid: string,
) {
  const quotation = (
    await db
      .collection("workspaces")
      .doc(workspaceId)
      .collection("quotations")
      .doc(quotationId)
      .get()
  ).data();
  if (!quotation || quotation.status !== "approved") return 0;
  const locationId = String(quotation.locationId ?? MAIN_LOCATION_ID);
  const where = await locationName(db, workspaceId, locationId);
  return sendToWorkspace(db, {
    workspaceId,
    event: "quotation-approved",
    eventId: quotationId,
    targets: [
      { locationId: MAIN_LOCATION_ID, roles: ["admin"] },
      { locationId, roles: ["admin"] },
    ],
    actorUid,
    build: (slug) => ({
      title: `Cotización ${String(quotation.folio)} aprobada`,
      body: `${String(quotation.customerName ?? "Sin cliente")} · ${formatCents(Number(quotation.totalCents) || 0)} · ${where}`,
      path: `/${slug}/cotizaciones/${quotationId}`,
    }),
  });
}

/**
 * Pago en línea (Fase 18): lo confirmó el proveedor y ya quedó en la venta o cotización. Avisa a
 * admin y ventas de esa ubicación (quienes entregan). `eventId` es el de la bitácora del webhook:
 * el mismo aviso repetido no vuelve a sonar.
 */
async function notifyOnlinePaymentUnsafe(
  db: Firestore,
  workspaceId: string,
  eventId: string,
  input: { locationId: string; amountCents: number; refund: boolean; folio: string; path: string },
) {
  const where = await locationName(db, workspaceId, input.locationId);
  return sendToWorkspace(db, {
    workspaceId,
    event: "online-payment",
    eventId,
    targets: [{ locationId: input.locationId, roles: ["admin", "ventas"] }],
    actorUid: null,
    build: (slug) => ({
      title: input.refund
        ? `Reembolso en línea · ${input.folio}`
        : `Pago en línea recibido · ${input.folio}`,
      body: `${formatCents(input.amountCents)} · ${where}`,
      path: `/${slug}${input.path}`,
    }),
  });
}

/** Ninguna lectura ni envío de un aviso puede tumbar la ruta que lo dispara. */
function guarded<Args extends unknown[]>(
  label: string,
  run: (...args: Args) => Promise<number>,
): (...args: Args) => Promise<number> {
  return async (...args) => {
    try {
      return await run(...args);
    } catch (error) {
      logger.ignored(`push.${label}`, error, "un aviso push nunca tumba la operación");
      return 0;
    }
  };
}

export const notifyTicketCreated = guarded("ticket", notifyTicketCreatedUnsafe);
export const notifyRequestCreated = guarded("request", notifyRequestCreatedUnsafe);
export const notifyRequestAnswered = guarded("request-answered", notifyRequestAnsweredUnsafe);
export const notifyTransferSent = guarded("transfer-sent", notifyTransferSentUnsafe);
export const notifyQuotationApproved = guarded("quotation-approved", notifyQuotationApprovedUnsafe);
export const notifyOnlinePayment = guarded("online-payment", notifyOnlinePaymentUnsafe);

/**
 * Algo llegó a su mínimo en una ubicación (Fase 24, D-24.4): admin y ventas de ahí. Quien hizo la
 * venta también se entera (puede ser quien surte). `eventId` lleva la hora del cruce: resurtir y
 * volver a bajar avisa otra vez.
 */
export async function notifyLowStock(
  db: Firestore,
  workspaceId: string,
  input: { locationId: string; productId: string; productName: string; qty: number; at: number },
): Promise<number> {
  try {
    const where = await locationName(db, workspaceId, input.locationId);
    return await sendToWorkspace(db, {
      workspaceId,
      event: "low-stock",
      eventId: `${input.locationId}__${input.productId}__${input.at}`,
      targets: [{ locationId: input.locationId, roles: ["admin", "ventas"] }],
      actorUid: null,
      build: (slug) => ({
        title:
          input.qty <= 0
            ? `Se acabó: ${input.productName}`
            : `Se está acabando: ${input.productName}`,
        body: `${input.qty <= 0 ? "Ya no hay" : `Quedan ${input.qty}`} en ${where}.`,
        path: `/${slug}/${input.locationId === MAIN_LOCATION_ID ? "inventario" : "existencias"}`,
      }),
    });
  } catch (error) {
    logger.ignored("push.notifyLowStock", error, "un aviso push nunca tumba la operación");
    return 0;
  }
}
