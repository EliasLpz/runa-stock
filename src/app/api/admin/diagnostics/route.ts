import { NextResponse } from "next/server";
import { z } from "zod";
import { renderEmail } from "@/shared/api/email/layout";
import { sendEmail } from "@/shared/api/email/server";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

/**
 * Pruebas de la plataforma desde Super admin (fase 2): comprobar que los errores llegan a Error
 * Reporting y que Resend manda correos, sin esperar a que algo falle de verdad. Sólo super admin.
 *
 * - `log`: registra un error de servidor marcado como prueba. El de navegador lo manda el panel.
 * - `email`: manda un correo de prueba al correo de quien lo pide (nunca a otra dirección).
 *
 * No escribe en Firestore ni cuenta contra el tope de ninguna bodega.
 */
const bodySchema = z.object({ check: z.enum(["log", "email"]) });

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
