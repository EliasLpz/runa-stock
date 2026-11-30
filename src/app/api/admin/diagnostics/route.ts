import { NextResponse } from "next/server";
import { z } from "zod";
import { renderEmail } from "@/shared/api/email/layout";
import { sendEmail } from "@/shared/api/email/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

/**
 * Pruebas de salud desde `/admin` → Pruebas (fase 2): comprobar que algo funciona sin pasar por un
 * flujo ni esperar a que falle de verdad. Sólo super admin. Cada prueba es un `check`; agregar una
 * es sumar un valor al enum, su rama aquí y su entrada en `features/diagnostics/model/checks.ts`.
 *
 * - `log`: registra un error de servidor marcado como prueba. El de navegador lo manda el panel.
 * - `email`: manda un correo de prueba al correo de quien lo pide (nunca a otra dirección).
 * - `firestore`: lee un documento con el Admin SDK y mide cuánto tarda.
 *
 * No escribe en Firestore ni cuenta contra el tope de ninguna bodega.
 */
const bodySchema = z.object({ check: z.enum(["log", "email", "firestore"]) });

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
  const message = renderEmail({
    preheader: "Si lees esto, Resend ya manda correos desde Runa Stock.",
    title: "Correo de prueba",
    paragraphs: [
      "Este correo lo mandó Runa Stock desde Super admin para comprobar que el envío funciona.",
      `Marca de la prueba: ${marker}`,
    ],
  });
  const result = await sendEmail({
    to,
    subject: `Prueba de correo de Runa Stock (${marker})`,
    tags: { template: "prueba" },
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
