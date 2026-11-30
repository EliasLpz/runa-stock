import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { addPushToken } from "@/entities/push/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { logger } from "@/shared/lib/logger";
import { authorizeRequest } from "@/shared/lib/verifyRequestUser";

const bodySchema = z.object({ token: z.string().trim().min(20).max(4096) });

/**
 * Dispositivos de quien tiene la sesión para las notificaciones push (Ajustes 3). Los guarda el
 * servidor en `users/{uid}.pushTokens`: las reglas no dejan al cliente escribir ese campo, así que
 * nadie mete tokens en la cuenta de otro ni llena la lista sin tope.
 */
export async function POST(request: Request) {
  return change(request, "add");
}

export async function DELETE(request: Request) {
  return change(request, "remove");
}

async function change(request: Request, action: "add" | "remove") {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Token inválido" }, { status: 400 });

  const ref = db.collection("users").doc(auth.user.uid);
  try {
    if (action === "remove") {
      await ref.update({ pushTokens: FieldValue.arrayRemove(body.data.token) });
      return NextResponse.json({ ok: true });
    }
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) return;
      transaction.update(ref, {
        pushTokens: addPushToken(snapshot.data()?.pushTokens, body.data.token),
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.serverError(`${action === "add" ? "POST" : "DELETE"} /api/push/tokens`, error);
    return NextResponse.json({ error: "No se pudo guardar el dispositivo" }, { status: 500 });
  }
}
