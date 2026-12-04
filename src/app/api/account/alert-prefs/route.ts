import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = z
  .object({ lowStockPush: z.boolean().optional(), lowStockEmail: z.boolean().optional() })
  .refine((body) => Object.keys(body).length > 0);

/**
 * Qué avisos de existencia baja quiere cada quien (Fase 24, D-24.6): push y correo, encendidos por
 * omisión. Sólo su propia cuenta; las reglas no abren `users/{uid}.alertPrefs` al cliente.
 */
export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  try {
    await db.collection("users").doc(auth.user.uid).set({ alertPrefs: body.data }, { merge: true });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.serverError("POST /api/account/alert-prefs", error, { uid: auth.user.uid });
    return NextResponse.json({ error: "No se pudo guardar" }, { status: 500 });
  }
}
