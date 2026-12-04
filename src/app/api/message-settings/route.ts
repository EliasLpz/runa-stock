import { NextResponse } from "next/server";
import { z } from "zod";
import {
  canActorEditMessages,
  messageSettingsInputSchema,
  saveMessageSettings,
} from "@/entities/messaging/server";
import { locationExists } from "@/entities/payment-details/server";
import { guardInventory, inventoryErrorResponse } from "../inventory/_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  locationId: z.string().min(1).max(120),
  messages: messageSettingsInputSchema,
});

/**
 * Guarda los textos de WhatsApp de una ubicación (Fase 20, D-20.4). Mismo criterio que los datos
 * de pago: sólo el admin de esa ubicación (en un punto, por acceso propio). No tiene bandera: los
 * textos sólo cambian lo que ya se mandaba.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const message = body.error.issues[0]?.message;
    return NextResponse.json({ error: message ?? "Petición inválida" }, { status: 400 });
  }
  const { workspaceId, locationId, messages } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    module: "settings",
    flag: null,
    deniedMessage: "Sólo el admin de esta ubicación cambia sus mensajes",
    authorize: async (actor, db) =>
      canActorEditMessages(actor, locationId) &&
      (await locationExists(db, workspaceId, locationId)),
  });
  if (!guard.ok) return guard.response;
  try {
    await saveMessageSettings(guard.context.db, {
      workspaceId,
      locationId,
      messages,
      actorName: guard.context.actorName,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return inventoryErrorResponse("POST /api/message-settings", error, { workspaceId });
  }
}
