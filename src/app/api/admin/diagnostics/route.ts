import { NextResponse } from "next/server";
import { z } from "zod";
import { lowStockDigestEmail } from "@/entities/inventory/server";
import { inviteEmail } from "@/entities/member/server";
import { notifyLowStock } from "@/entities/push/server";
import { ticketCustomerEmail } from "@/entities/ticket/server";
import { workspaceApprovedEmail } from "@/entities/workspace/server";
import { renderEmail, type RenderedEmail } from "@/shared/api/email/layout";
import { emailBaseUrl, emailBrandFromWorkspace, sendEmail } from "@/shared/api/email/server";
import type { Firestore } from "firebase-admin/firestore";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

/**
 * Pruebas de salud desde `/admin` → Pruebas (fase 2): comprobar que algo funciona sin pasar por un
 * flujo ni esperar a que falle de verdad. Sólo super admin. Cada prueba es un `check`; agregar una
 * es sumar un valor al enum, su rama aquí y su entrada en `features/diagnostics/model/checks.ts`.
 *
 * - `log`: registra un error de servidor marcado como prueba. El de navegador lo manda el panel.
 * - `email`: manda un correo de prueba al correo de quien lo pide (nunca a otra dirección). Con
 *   `template`, manda esa plantilla con datos de ejemplo (`sampleEmail`) para revisarla tal cual,
 *   con la marca de la bodega propia del super admin (`workspaces/{uid}`: nombre, título de su
 *   tienda, enlace y correo de contacto) si la tiene; si no, la de ejemplo.
 * - `firestore`: lee un documento con el Admin SDK y mide cuánto tarda.
 * - `push-existencia`: el aviso push de "se está acabando" con un producto de ejemplo, sólo a la
 *   gente de la bodega propia del super admin (`workspaces/{uid}`), sin esperar a una venta.
 *
 * No escribe en Firestore ni cuenta contra el tope de ninguna bodega.
 */

/** Plantillas que se pueden probar. Una nueva se suma aquí y en `sampleEmail`. */
const EMAIL_SAMPLE_TEMPLATES = [
  "basico",
  "invitacion",
  "bodega-aprobada",
  "ticket-recibido",
  "ticket-listo",
  "ticket-cancelado",
  "existencia-baja",
  "campana",
] as const;
type EmailSampleTemplate = (typeof EMAIL_SAMPLE_TEMPLATES)[number];

const bodySchema = z.object({
  check: z.enum(["log", "email", "firestore", "push-existencia"]),
  /** Plantilla del correo de prueba; sin ella, el correo básico. */
  template: z.enum(EMAIL_SAMPLE_TEMPLATES).optional(),
});

const SAMPLE_TICKET = {
  ticketId: "prueba0000",
  customerName: "Lupita Hernández",
  lines: [
    { name: "Cable USB-C 1 m", condition: "good" as const, qty: 2, priceCents: 8900 },
    { name: "Mouse inalámbrico", condition: "detail" as const, qty: 1, priceCents: 15000 },
  ],
  totalCents: 32800,
  note: "Paso el sábado en la mañana",
  whatsapp: "55 1234 5678",
};

/** Marca con la que salen los correos de prueba: la de la bodega del super admin, o la de ejemplo. */
type SampleBrand = {
  workspaceName: string;
  storeTitle: string;
  /** Enlace público de la bodega (`/{username}`), o `null` si no tiene. */
  slug: string | null;
  /** Correo de contacto de sus PDF, que es el `Reply-To` de los correos de su tienda. */
  replyTo: string | null;
  /** Quien "invita" en la invitación de ejemplo: el super admin. */
  inviterName: string | null;
  /** Logo y color de la bodega; sin ellos, la marca de Runa Stock. */
  logoUrl: string | null;
  color: string | null;
};

const SAMPLE_BRAND: SampleBrand = {
  workspaceName: "Bodega de ejemplo",
  storeTitle: "Tienda de ejemplo",
  slug: null,
  replyTo: null,
  inviterName: null,
  logoUrl: null,
  color: null,
};

async function loadSampleBrand(db: Firestore | null, uid: string): Promise<SampleBrand> {
  if (!db) return SAMPLE_BRAND;
  try {
    const workspaceRef = db.collection("workspaces").doc(uid);
    const [user, workspace, storefront, settings] = await Promise.all([
      db.collection("users").doc(uid).get(),
      workspaceRef.get(),
      db.collection("storefronts").doc(`${uid}__main`).get(),
      workspaceRef.collection("pdfSettings").doc("main").get(),
    ]);
    const displayName = user.data()?.displayName;
    const inviterName =
      typeof displayName === "string" && displayName.trim() ? displayName.trim() : null;
    const data = workspace.data();
    const name = typeof data?.name === "string" ? data.name.trim() : "";
    if (!name) return { ...SAMPLE_BRAND, inviterName };
    const title = storefront.data()?.title;
    const email = settings.data()?.email;
    return {
      workspaceName: name,
      storeTitle: typeof title === "string" && title.trim() ? title.trim() : name,
      slug: typeof data?.username === "string" && data.username ? data.username : null,
      replyTo: typeof email === "string" && email ? email : null,
      inviterName,
      logoUrl: emailBrandFromWorkspace(data).logoUrl ?? null,
      color: emailBrandFromWorkspace(data).color ?? null,
    };
  } catch (error) {
    logger.serverError("diagnostics.loadSampleBrand", error);
    return SAMPLE_BRAND;
  }
}

type SampleEmail = RenderedEmail & {
  subject: string;
  fromName?: string;
  /** Remitente propio (las campañas salen de su subdominio). */
  fromAddress?: string;
  replyTo?: string | null;
};

const SAMPLE_LOW_STOCK = [
  { productName: "Cable USB-C 1 m", qty: 2, min: 3 },
  { productName: "Mouse inalámbrico", qty: 0, min: 2 },
];

/** El correo de cada plantilla con datos de ejemplo; remitente y `Reply-To` como saldrían de verdad. */
function sampleEmail(
  template: EmailSampleTemplate,
  marker: string,
  brand: SampleBrand,
): SampleEmail {
  const base = emailBaseUrl();
  const workspaceUrl = brand.slug ? `${base}/${brand.slug}` : `${base}/login`;
  const emailBrand = (name: string) => ({ name, logoUrl: brand.logoUrl, color: brand.color });
  const ticket = {
    ...SAMPLE_TICKET,
    storeTitle: brand.storeTitle,
    brand: emailBrand(brand.storeTitle),
    // El pedido de ejemplo no existe: el enlace lleva a la tienda, que sí.
    trackingUrl: workspaceUrl,
  };
  const storeEmail = (kind: "received" | "ready" | "cancelled"): SampleEmail => ({
    ...ticketCustomerEmail({ ...ticket, kind }),
    fromName: `${brand.storeTitle} vía Runa Stock`,
    replyTo: brand.replyTo,
  });
  switch (template) {
    case "invitacion":
      return {
        ...inviteEmail({
          workspaceName: brand.workspaceName,
          inviterName: brand.inviterName,
          email: "persona@ejemplo.com",
          expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
          loginUrl: `${base}/login`,
          brand: emailBrand(brand.workspaceName),
        }),
        fromName: `${brand.workspaceName} vía Runa Stock`,
      };
    case "bodega-aprobada":
      // Como el real (`/api/admin/workspaces/[wid]/status`): de "Runa Stock", contestar a soporte.
      return {
        ...workspaceApprovedEmail({
          workspaceName: brand.workspaceName,
          workspaceUrl,
          approverName: brand.inviterName,
          approvedAt: Date.now(),
          brand: emailBrand(brand.workspaceName),
        }),
        replyTo: "support@runaforge.app",
      };
    case "ticket-recibido":
      return storeEmail("received");
    case "ticket-listo":
      return storeEmail("ready");
    case "ticket-cancelado":
      return storeEmail("cancelled");
    case "existencia-baja":
      // Como el del cron (`/api/cron/low-stock`), con dos productos de ejemplo.
      return {
        ...lowStockDigestEmail({
          brand: emailBrand(brand.workspaceName),
          where: "Bodega principal",
          rows: SAMPLE_LOW_STOCK,
          url: brand.slug ? `${workspaceUrl}/inventario` : workspaceUrl,
        }),
        fromName: brand.workspaceName,
      };
    case "campana":
      // Como una campaña (`sendCampaign`): desde `CAMPAIGN_FROM_ADDRESS`, con la marca de la bodega
      // y su pie de baja (aquí el enlace lleva a la plataforma: no hay cliente que dar de baja).
      return {
        subject: "Llegaron fundas nuevas",
        ...renderEmail({
          preheader: "Tenemos fundas nuevas para los modelos más pedidos.",
          title: "Llegaron fundas nuevas",
          paragraphs: [
            "Tenemos fundas nuevas para los modelos más pedidos.",
            "Pasa a verlas o pídelas desde la tienda.",
          ],
          cta: { label: "Ir a la tienda", url: workspaceUrl },
          footnote: `Te llegó porque aceptaste recibir promociones de ${brand.workspaceName}.`,
          unsubscribe: { label: "Ya no quiero recibir estos correos", url: base },
          brand: emailBrand(brand.workspaceName),
        }),
        fromName: brand.workspaceName,
        fromAddress: process.env.CAMPAIGN_FROM_ADDRESS?.trim() || undefined,
        replyTo: brand.replyTo,
      };
    default:
      return {
        subject: "Prueba de correo de Runa Stock",
        ...renderEmail({
          preheader: "Si lees esto, Resend ya manda correos desde Runa Stock.",
          title: "Correo de prueba",
          paragraphs: [
            "Este correo lo mandó Runa Stock desde Super admin para comprobar que el envío funciona.",
            `Marca de la prueba: ${marker}`,
          ],
        }),
      };
  }
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, { requirePlatformAdmin: true });
  if (!auth.ok) return auth.response;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  }

  const marker = `prueba-${Date.now().toString(36)}`;

  if (parsed.data.check === "log") {
    logger.serverError(
      "Prueba de registro de errores (servidor)",
      new Error(`Error de prueba de Runa Stock ${marker}`),
      { prueba: true, marker },
    );
    return NextResponse.json({ ok: true, marker });
  }

  if (parsed.data.check === "firestore") {
    const db = getAdminFirestore();
    if (!db)
      return NextResponse.json({ error: "Servidor sin credenciales de Firebase" }, { status: 503 });
    const started = Date.now();
    try {
      await db.collection("appConfig").doc("featureFlags").get();
      return NextResponse.json({ ok: true, marker, ms: Date.now() - started });
    } catch (error) {
      logger.serverError("Prueba de Firestore (servidor)", error);
      return NextResponse.json(
        {
          error: `Firestore no respondió: ${error instanceof Error ? error.message : String(error)}`,
        },
        { status: 502 },
      );
    }
  }

  if (parsed.data.check === "push-existencia") {
    const db = getAdminFirestore();
    if (!db)
      return NextResponse.json({ error: "Servidor sin credenciales de Firebase" }, { status: 503 });
    const workspace = await db.collection("workspaces").doc(auth.user.uid).get();
    if (!workspace.exists) {
      return NextResponse.json(
        { error: "No tienes bodega propia a la cual avisar" },
        { status: 400 },
      );
    }
    const devices = await notifyLowStock(db, auth.user.uid, {
      locationId: "main",
      productId: `prueba-${marker}`,
      productName: `Producto de prueba (${marker})`,
      qty: 2,
      at: Date.now(),
    });
    return NextResponse.json({ ok: true, marker, devices });
  }

  if (parsed.data.template === "campana" && !process.env.CAMPAIGN_FROM_ADDRESS?.trim()) {
    return NextResponse.json(
      { error: "Falta CAMPAIGN_FROM_ADDRESS en el servidor: no se mandó nada" },
      { status: 503 },
    );
  }

  const to = auth.user.email;
  if (!to) {
    return NextResponse.json({ error: "Tu cuenta no tiene correo" }, { status: 400 });
  }
  const template = parsed.data.template ?? "basico";
  const brand = await loadSampleBrand(getAdminFirestore(), auth.user.uid);
  const { subject, fromName, fromAddress, replyTo, ...message } = sampleEmail(
    template,
    marker,
    brand,
  );
  // Siempre a quien lo pide: `to` sale de su token, nunca del cuerpo ni de la bodega.
  const result = await sendEmail({
    to,
    subject: `[Prueba] ${subject} (${marker})`,
    fromName,
    fromAddress,
    replyTo,
    tags: { template: `prueba-${template}` },
    ...message,
  });
  if (result.status === "sent") return NextResponse.json({ ok: true, marker, id: result.id });
  if (result.status === "skipped") {
    return NextResponse.json(
      { error: "Falta RESEND_API_KEY en el servidor: no se mandó nada" },
      { status: 503 },
    );
  }
  return NextResponse.json({ error: `Resend no lo aceptó: ${result.error}` }, { status: 502 });
}
