import { NextResponse } from "next/server";
import { z } from "zod";
import {
  notifyRequestAnswered,
  notifyRequestCreated,
  notifyTicketCreated,
} from "@/entities/push/server";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { verifyRequestUser } from "@/shared/lib/verifyRequestUser";

const bodySchema = z.object({
  workspaceId: z.string().min(1).max(128),
  event: z.enum(["ticket", "request", "request-answered"]),
  id: z.string().min(1).max(128),
});

/**
 * Avisos de lo que el cliente escribe directo en Firestore (Ajustes 3): el pedido de la tienda
 * (público, sin sesión), la solicitud de un punto y su respuesta. Lo demás (asignación enviada,
 * cotización aprobada) lo avisa su propia ruta.
 *
 * Es pública a propósito, como en Runa Forge, pero no confía en lo que recibe: lee el documento,
 * exige que sea reciente y avisa una sola vez por hecho (`pushLog`). Lo peor que se logra
 * llamándola a mano es que salga el aviso que de todos modos tenía que salir.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ ok: true, skipped: true });

  const { workspaceId, event, id } = body.data;
  if (event === "ticket") await notifyTicketCreated(db, workspaceId, id);
  else if (event === "request") await notifyRequestCreated(db, workspaceId, id);
  else await notifyRequestAnswered(db, workspaceId, id, await verifyRequestUser(request));
  return NextResponse.json({ ok: true });
}
