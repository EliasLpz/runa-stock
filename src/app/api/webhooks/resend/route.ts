import { NextResponse } from "next/server";
import { handleResendEvent } from "@/entities/campaign/server";
import { verifyResendSignature } from "@/shared/api/email/webhook";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";

/**
 * Avisos de Resend (Fase 25, D-25.8): un correo de campaña que rebotó o que marcaron como spam apaga
 * las promociones de ese cliente. Firmado con `RESEND_WEBHOOK_SECRET`; sin ella responde 503.
 */
export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "Webhook sin configurar" }, { status: 503 });
  const body = await request.text();
  const valid = verifyResendSignature(
    secret,
    {
      id: request.headers.get("svix-id"),
      timestamp: request.headers.get("svix-timestamp"),
      signature: request.headers.get("svix-signature"),
    },
    body,
  );
  if (!valid) return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  let event: unknown;
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });
  }
  try {
    const result = await handleResendEvent(
      db,
      (event ?? {}) as { type?: unknown; data?: { email_id?: unknown } },
    );
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    logger.serverError("POST /api/webhooks/resend", error);
    return NextResponse.json({ error: "No se pudo procesar" }, { status: 500 });
  }
}
