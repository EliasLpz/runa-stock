import { NextResponse } from "next/server";
import { z } from "zod";
import { inviteEmail } from "@/entities/member/server";
import { ticketCustomerEmail } from "@/entities/ticket/server";
import { workspaceApprovedEmail } from "@/entities/workspace/server";
import { renderEmail, type RenderedEmail } from "@/shared/api/email/layout";
import { emailBaseUrl, sendEmail } from "@/shared/api/email/server";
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
 *   `template`, manda esa plantilla con datos de ejemplo (`sampleEmail`) para revisarla tal cual.
 * - `firestore`: lee un documento con el Admin SDK y mide cuánto tarda.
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
] as const;
type EmailSampleTemplate = (typeof EMAIL_SAMPLE_TEMPLATES)[number];

const bodySchema = z.object({
  check: z.enum(["log", "email", "firestore"]),
  /** Plantilla del correo de prueba; sin ella, el correo básico. */
  template: z.enum(EMAIL_SAMPLE_TEMPLATES).optional(),
});

const SAMPLE_TICKET = {
  ticketId: "prueba0000",
  storeTitle: "Tienda de ejemplo",
  customerName: "Lupita Hernández",
  lines: [
    { name: "Cable USB-C 1 m", condition: "good" as const, qty: 2, priceCents: 8900 },
    { name: "Mouse inalámbrico", condition: "detail" as const, qty: 1, priceCents: 15000 },
  ],
  totalCents: 32800,
  note: "Paso el sábado en la mañana",
  whatsapp: "55 1234 5678",
};

/** El correo de cada plantilla con datos de ejemplo; `fromName` como saldría de verdad. */
function sampleEmail(
  template: EmailSampleTemplate,
  marker: string,
): RenderedEmail & { subject: string; fromName?: string } {
  const base = emailBaseUrl();
  const ticket = { ...SAMPLE_TICKET, trackingUrl: `${base}/login` };
  switch (template) {
    case "invitacion":
      return {
        ...inviteEmail({
          workspaceName: "Bodega de ejemplo",
          inviterName: "Charly",
          email: "persona@ejemplo.com",
          expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
          loginUrl: `${base}/login`,
        }),
        fromName: "Bodega de ejemplo vía Runa Stock",
      };
    case "bodega-aprobada":
      return workspaceApprovedEmail({
        workspaceName: "Bodega de ejemplo",
        workspaceUrl: `${base}/login`,
      });
    case "ticket-recibido":
      return {
        ...ticketCustomerEmail({ ...ticket, kind: "received" }),
        fromName: "Tienda de ejemplo vía Runa Stock",
      };
    case "ticket-listo":
      return {
        ...ticketCustomerEmail({ ...ticket, kind: "ready" }),
        fromName: "Tienda de ejemplo vía Runa Stock",
      };
    case "ticket-cancelado":
      return {
        ...ticketCustomerEmail({ ...ticket, kind: "cancelled" }),
        fromName: "Tienda de ejemplo vía Runa Stock",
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

  const to = auth.user.email;
  if (!to) {
    return NextResponse.json({ error: "Tu cuenta no tiene correo" }, { status: 400 });
  }
  const template = parsed.data.template ?? "basico";
  const { subject, fromName, ...message } = sampleEmail(template, marker);
  const result = await sendEmail({
    to,
    subject: `[Prueba] ${subject} (${marker})`,
    fromName,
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
