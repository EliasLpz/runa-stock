import "server-only";
import { randomBytes } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { CUSTOMER_LINKS_COLLECTION } from "@/entities/customer/model/schema";
import { parseCustomerMarketing } from "@/entities/customer/model/marketing";
import { InventoryError } from "@/entities/inventory/model/errors";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { storefrontId } from "@/entities/storefront/model/schema";
import { renderEmail } from "@/shared/api/email/layout";
import {
  emailBaseUrl,
  loadWorkspaceEmailBrand,
  sendEmail,
  sendEmailBatch,
  type BatchEmail,
} from "@/shared/api/email/server";
import { logger } from "@/shared/lib/logger";
import {
  ANNOUNCEMENT_LOG_MAX,
  announcementEmailContent,
  announcementRecipients,
  type AnnouncementCandidate,
  type AnnouncementInput,
} from "./model/announcement";
import {
  campaignAudience,
  campaignMonth,
  campaignParagraphs,
  parseCampaignLimit,
  type CampaignCandidate,
  type CampaignContent,
} from "./model/campaign";

type Data = Record<string, unknown>;
const DAY_MS = 24 * 60 * 60 * 1000;
const str = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/* ---------------------------------------------------------------------------------------------- *
 * Novedades de Runa Stock (D-25.1 y D-25.2)
 * ---------------------------------------------------------------------------------------------- */

/** Dueños (y admins) de todas las bodegas, con el estado de su bodega y de su cuenta. */
export async function loadAnnouncementCandidates(db: Firestore): Promise<AnnouncementCandidate[]> {
  const workspaces = await db.collection("workspaces").get();
  const users = new Map<string, Data | null>();
  const user = async (uid: string) => {
    if (!users.has(uid))
      users.set(uid, (await db.collection("users").doc(uid).get()).data() ?? null);
    return users.get(uid) ?? null;
  };
  const candidates: AnnouncementCandidate[] = [];
  for (const workspace of workspaces.docs) {
    const data = workspace.data();
    const workspaceStatus =
      data.status === "active" || data.status === "suspended" ? data.status : "pending";
    const owner = await user(workspace.id);
    candidates.push({
      email: str(owner?.email),
      kind: "owner",
      workspaceStatus,
      userStatus: owner?.status === "suspended" ? "suspended" : owner ? "active" : null,
    });
    if (workspaceStatus !== "active") continue;
    const members = await workspace.ref.collection("members").get();
    for (const member of members.docs) {
      const access = (member.data().access ?? {}) as Record<string, unknown>;
      if (!Object.values(access).includes("admin")) continue;
      const profile = await user(member.id);
      candidates.push({
        email: str(profile?.email) ?? str(member.data().email),
        kind: "admin",
        workspaceStatus,
        userStatus: profile?.status === "suspended" ? "suspended" : profile ? "active" : null,
      });
    }
  }
  return candidates;
}

export type AnnouncementResult = { id: string; recipients: number; sent: number; failed: number };

/**
 * Manda una novedad por correo en tandas de 100 y deja su bitácora en `platformAnnouncements`. Sin
 * `RESEND_API_KEY` no se manda nada (503).
 */
export async function sendAnnouncement(
  db: Firestore,
  input: AnnouncementInput,
  actor: { name: string | null },
  now = Date.now(),
): Promise<AnnouncementResult> {
  if (!process.env.RESEND_API_KEY) {
    throw new InventoryError(503, "Falta RESEND_API_KEY: no se puede mandar correo");
  }
  const recipients = announcementRecipients(await loadAnnouncementCandidates(db), input.audience);
  if (recipients.length === 0) throw new InventoryError(400, "No hay a quién mandarla");
  const ref = db.collection("platformAnnouncements").doc();
  await ref.set({
    title: input.title,
    points: input.points,
    linkUrl: input.linkUrl,
    linkLabel: input.linkLabel,
    audience: input.audience,
    status: "sending",
    recipients: recipients.length,
    sent: 0,
    failed: [],
    sentByName: actor.name,
    createdAt: now,
    sentAt: null,
  });
  const email = renderEmail(announcementEmailContent(input));
  const results =
    (await sendEmailBatch(
      recipients.map((to) => ({ to, subject: input.title, html: email.html, text: email.text })),
      { tag: "novedades" },
    )) ?? [];
  const failed = results.filter((result) => result.status === "failed").map((result) => result.to);
  const sent = results.length - failed.length;
  await ref.update({
    status: "sent",
    sent,
    failed: failed.slice(0, ANNOUNCEMENT_LOG_MAX),
    sentAt: Date.now(),
  });
  return { id: ref.id, recipients: recipients.length, sent, failed: failed.length };
}

/**
 * Una novedad de prueba sólo a `to` (el correo de quien la pide), tal como saldría, con «[Prueba]»
 * en el asunto. No deja bitácora ni cuenta como enviada.
 */
export async function sendAnnouncementTest(
  input: AnnouncementInput,
  to: string,
): Promise<{ to: string; id: string }> {
  const email = renderEmail(announcementEmailContent(input));
  const result = await sendEmail({
    to,
    subject: `[Prueba] ${input.title}`,
    html: email.html,
    text: email.text,
    tags: { kind: "novedades-prueba" },
  });
  if (result.status === "sent") return { to, id: result.id };
  if (result.status === "skipped") {
    throw new InventoryError(503, "Falta RESEND_API_KEY: no se puede mandar correo");
  }
  throw new InventoryError(502, `Resend no lo aceptó: ${result.error}`);
}

/* ---------------------------------------------------------------------------------------------- *
 * Campañas de una bodega (D-25.4 a D-25.9)
 * ---------------------------------------------------------------------------------------------- */

export const CAMPAIGN_DELIVERIES = "campaignDeliveries";
export const MARKETING_UNSUBSCRIBES = "marketingUnsubscribes";

/** Dirección de la tienda de esa ubicación en la plataforma, o `null` si no tiene. */
async function storeUrlOf(db: Firestore, workspaceId: string, locationId: string) {
  const data = (
    await db.collection("storefronts").doc(storefrontId(workspaceId, locationId)).get()
  ).data();
  const slug = str(data?.workspaceSlug);
  if (!slug || data?.isOpen !== true) return null;
  const branchSlug = str(data?.branchSlug);
  const base = `${emailBaseUrl()}/${encodeURIComponent(slug)}`;
  return locationId === MAIN_LOCATION_ID || !branchSlug
    ? base
    : `${base}/p/${encodeURIComponent(branchSlug)}`;
}

export type CampaignRequest = {
  workspaceId: string;
  locationId: string;
  content: CampaignContent;
  actor: { uid: string; name: string | null };
  dryRun: boolean;
  now?: number;
};

export type CampaignPreview = { recipients: number; limit: number; remaining: number };
export type CampaignResult = CampaignPreview & { id: string; sent: number; failed: number };

/** Clientes de la ubicación que aceptaron y, si se pidió, sin compras desde la fecha de corte. */
async function loadAudience(
  db: Firestore,
  workspaceId: string,
  locationId: string,
  inactiveDays: number,
  now: number,
) {
  const root = db.collection("workspaces").doc(workspaceId);
  const links = await root
    .collection(CUSTOMER_LINKS_COLLECTION)
    .where("locationId", "==", locationId)
    .get();
  const candidates: CampaignCandidate[] = links.docs.map((document) => {
    const data = document.data();
    return {
      linkId: document.id,
      personId: String(data.personId ?? ""),
      email: str(data.email),
      marketing: parseCustomerMarketing(data.marketing),
      archivedAt: typeof data.archivedAt === "number" ? data.archivedAt : null,
    };
  });
  let recentBuyers: Set<string> | null = null;
  if (inactiveDays > 0) {
    const sales = await root
      .collection("sales")
      .where("locationId", "==", locationId)
      .where("createdAt", ">=", now - inactiveDays * DAY_MS)
      .get();
    recentBuyers = new Set(
      sales.docs
        .map((document) => document.data())
        .filter((sale) => sale.status !== "cancelled" && typeof sale.customerId === "string")
        .map((sale) => String(sale.customerId)),
    );
  }
  return { audience: campaignAudience(candidates, recentBuyers), candidates: links.docs };
}

/**
 * Arma y manda una campaña (o sólo cuenta a quién iría, con `dryRun`). El tope del mes se aparta
 * antes de mandar (dos campañas a la vez no lo rebasan) y se devuelve lo que no salió.
 */
export async function sendCampaign(
  db: Firestore,
  request: CampaignRequest,
): Promise<CampaignPreview | CampaignResult> {
  const { workspaceId, locationId, content } = request;
  const now = request.now ?? Date.now();
  const root = db.collection("workspaces").doc(workspaceId);
  const workspace = (await root.get()).data();
  if (!workspace) throw new InventoryError(404, "La bodega no existe");
  const limit = parseCampaignLimit(workspace.campaignMonthlyLimit);
  if (limit === 0) {
    throw new InventoryError(
      403,
      "Las campañas no están activas en tu bodega. Pídeselas a Runa Stock.",
    );
  }
  const usageRef = root.collection("campaignUsage").doc(campaignMonth(now));
  const used = Number((await usageRef.get()).data()?.count ?? 0);
  const { audience, candidates } = await loadAudience(
    db,
    workspaceId,
    locationId,
    content.inactiveDays,
    now,
  );
  const preview = { recipients: audience.length, limit, remaining: Math.max(0, limit - used) };
  if (request.dryRun) return preview;

  const fromAddress = process.env.CAMPAIGN_FROM_ADDRESS?.trim();
  if (!fromAddress) {
    throw new InventoryError(503, "Falta configurar el remitente de campañas en Runa Stock");
  }
  if (!process.env.RESEND_API_KEY) {
    throw new InventoryError(503, "Falta RESEND_API_KEY: no se puede mandar correo");
  }
  if (audience.length === 0) throw new InventoryError(400, "No hay clientes a quién mandarla");

  // Aparta el tope en una transacción: si no cabe completa, no se manda nada.
  await db.runTransaction(async (transaction) => {
    const usage = await transaction.get(usageRef);
    const count = Number(usage.data()?.count ?? 0);
    if (count + audience.length > limit) {
      throw new InventoryError(
        409,
        `Te quedan ${Math.max(0, limit - count)} correos este mes y la campaña va a ${audience.length}`,
      );
    }
    transaction.set(usageRef, { count: count + audience.length, updatedAt: now }, { merge: true });
  });

  // Ficha de baja de cada cliente (la misma siempre).
  const linkDocs = new Map(candidates.map((document) => [document.id, document]));
  const tokens = new Map<string, string>();
  let writes = db.batch();
  let pending = 0;
  const flush = async () => {
    if (pending > 0) await writes.commit();
    writes = db.batch();
    pending = 0;
  };
  for (const recipient of audience) {
    const document = linkDocs.get(recipient.linkId);
    const marketing = parseCustomerMarketing(document?.data().marketing);
    let token = marketing?.token ?? null;
    if (!token && document && marketing) {
      token = randomBytes(18).toString("base64url");
      writes.set(db.collection(MARKETING_UNSUBSCRIBES).doc(token), {
        workspaceId,
        linkId: recipient.linkId,
        createdAt: now,
      });
      writes.update(document.ref, { marketing: { ...marketing, token } });
      pending += 2;
      if (pending >= 400) await flush();
    }
    if (token) tokens.set(recipient.linkId, token);
  }
  await flush();

  const [brand, pdf, product, storeUrl] = await Promise.all([
    loadWorkspaceEmailBrand(db, workspaceId),
    root.collection("pdfSettings").doc("main").get(),
    content.productId ? root.collection("products").doc(content.productId).get() : null,
    storeUrlOf(db, workspaceId, locationId),
  ]);
  const productData = product?.data();
  const image = Array.isArray(productData?.images) ? str(productData.images[0]) : null;
  const productName = str(productData?.name);
  const buttonUrl =
    storeUrl && content.productId && productData
      ? // Sin calidad: la tienda abre el primer artículo del producto, sea nuevo o bueno (Fase 26).
        `${storeUrl}?producto=${encodeURIComponent(content.productId)}`
      : storeUrl;
  const base = emailBaseUrl();

  const emails: BatchEmail[] = [];
  const emailLinks: string[] = [];
  for (const recipient of audience) {
    const token = tokens.get(recipient.linkId);
    if (!token) continue;
    const rendered = renderEmail({
      preheader: campaignParagraphs(content.body)[0] ?? content.subject,
      title: content.subject,
      paragraphs: campaignParagraphs(content.body),
      image: image ? { url: image, alt: productName ?? content.subject } : undefined,
      cta: buttonUrl
        ? {
            label:
              content.buttonLabel || (content.productId ? "Ver en la tienda" : "Ir a la tienda"),
            url: buttonUrl,
          }
        : undefined,
      footnote: `Te llegó porque aceptaste recibir promociones de ${brand.name}.`,
      unsubscribe: { label: "Ya no quiero recibir estos correos", url: `${base}/baja/${token}` },
      brand,
    });
    emailLinks.push(recipient.linkId);
    emails.push({
      to: recipient.email,
      subject: content.subject,
      html: rendered.html,
      text: rendered.text,
      headers: {
        "List-Unsubscribe": `<${base}/api/unsubscribe/${token}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
  }

  const results =
    (await sendEmailBatch(emails, {
      fromName: brand.name,
      fromAddress,
      replyTo: str(pdf.data()?.email),
      tag: "campana",
    })) ?? [];
  const campaignRef = root.collection("campaigns").doc();
  const sent = results.filter((result) => result.status === "sent").length;
  const failed = audience.length - sent;

  writes = db.batch();
  pending = 0;
  for (const [index, result] of results.entries()) {
    if (result.status !== "sent") continue;
    writes.set(db.collection(CAMPAIGN_DELIVERIES).doc(result.id), {
      workspaceId,
      linkId: emailLinks[index] ?? null,
      campaignId: campaignRef.id,
      createdAt: now,
    });
    pending += 1;
    if (pending >= 400) await flush();
  }
  await flush();
  await campaignRef.set({
    locationId,
    subject: content.subject,
    body: content.body,
    productId: content.productId,
    inactiveDays: content.inactiveDays,
    recipients: audience.length,
    sent,
    failed,
    createdBy: request.actor.uid,
    createdByName: request.actor.name,
    createdAt: now,
  });
  if (failed > 0) {
    await db.runTransaction(async (transaction) => {
      const usage = await transaction.get(usageRef);
      const count = Number(usage.data()?.count ?? 0);
      transaction.set(
        usageRef,
        { count: Math.max(0, count - failed), updatedAt: now },
        {
          merge: true,
        },
      );
    });
  }
  return {
    ...preview,
    remaining: Math.max(0, preview.remaining - sent),
    id: campaignRef.id,
    sent,
    failed,
  };
}

/* ---------------------------------------------------------------------------------------------- *
 * Baja, rebotes y quejas (D-25.7 y D-25.8)
 * ---------------------------------------------------------------------------------------------- */

async function optOut(
  db: Firestore,
  workspaceId: string,
  linkId: string,
  reason: "link" | "bounce" | "complaint",
) {
  const ref = db
    .collection("workspaces")
    .doc(workspaceId)
    .collection(CUSTOMER_LINKS_COLLECTION)
    .doc(linkId);
  await db.runTransaction(async (transaction) => {
    const link = (await transaction.get(ref)).data();
    if (!link) return;
    const current = parseCustomerMarketing(link.marketing);
    if (current && !current.optIn && current.optOutAt) return;
    transaction.update(ref, {
      marketing: {
        optIn: false,
        email: current?.email ?? str(link.email),
        at: current?.at ?? null,
        source: current?.source ?? null,
        optOutAt: Date.now(),
        optOutReason: reason,
        token: current?.token ?? null,
      },
    });
  });
}

/** Nombre del negocio para la página de baja (o `null` si la ficha no existe). */
export async function unsubscribeInfo(db: Firestore, token: string): Promise<string | null> {
  const entry = (await db.collection(MARKETING_UNSUBSCRIBES).doc(token).get()).data();
  if (!entry || typeof entry.workspaceId !== "string") return null;
  const brand = await loadWorkspaceEmailBrand(db, entry.workspaceId);
  return brand.name;
}

/** Da de baja con la ficha del correo. `false` si la ficha no existe. */
export async function unsubscribeByToken(db: Firestore, token: string): Promise<boolean> {
  const entry = (await db.collection(MARKETING_UNSUBSCRIBES).doc(token).get()).data();
  if (!entry || typeof entry.workspaceId !== "string" || typeof entry.linkId !== "string") {
    return false;
  }
  await optOut(db, entry.workspaceId, entry.linkId, "link");
  return true;
}

/** Evento de Resend: un rebote o una queja apagan las promociones de ese cliente. */
export async function handleResendEvent(
  db: Firestore,
  event: { type?: unknown; data?: { email_id?: unknown } },
): Promise<"applied" | "ignored"> {
  const reason =
    event.type === "email.bounced"
      ? "bounce"
      : event.type === "email.complained"
        ? "complaint"
        : null;
  const emailId = event.data?.email_id;
  if (!reason || typeof emailId !== "string" || !emailId) return "ignored";
  const delivery = (await db.collection(CAMPAIGN_DELIVERIES).doc(emailId).get()).data();
  if (
    !delivery ||
    typeof delivery.workspaceId !== "string" ||
    typeof delivery.linkId !== "string"
  ) {
    return "ignored";
  }
  try {
    await optOut(db, delivery.workspaceId, delivery.linkId, reason);
    return "applied";
  } catch (error) {
    logger.serverError("handleResendEvent", error, { emailId });
    throw error;
  }
}
