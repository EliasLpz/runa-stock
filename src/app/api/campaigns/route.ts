import { NextResponse } from "next/server";
import { z } from "zod";
import { campaignContentSchema } from "@/entities/campaign/model/campaign";
import { sendCampaign } from "@/entities/campaign/server";
import { roleAtLocation } from "@/entities/member/server";
import { guardInventory, inventoryErrorResponse } from "../inventory/_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  locationId: z.string().min(1).max(128),
  content: campaignContentSchema,
  /** Sólo cuenta a quién iría y cuánto queda del tope; no manda nada. */
  dryRun: z.boolean().default(false),
});

/**
 * "Escribir a mis clientes" (Fase 25, D-25.4 a D-25.6): el admin de la ubicación manda una campaña a
 * sus clientes que aceptaron promociones, dentro del tope mensual de la bodega.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json(
      { error: body.error.issues[0]?.message ?? "Petición inválida" },
      { status: 400 },
    );
  }
  const { workspaceId, locationId, content, dryRun } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    module: "customers",
    flag: null,
    deniedMessage: "Sólo el admin de esta ubicación escribe a sus clientes",
    authorize: async (actor) => roleAtLocation(actor, locationId) === "admin",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await sendCampaign(guard.context.db, {
      workspaceId,
      locationId,
      content,
      dryRun,
      actor: { uid: guard.context.uid, name: guard.context.actorName },
    });
    return NextResponse.json(result, { status: dryRun ? 200 : 201 });
  } catch (error) {
    return inventoryErrorResponse("POST /api/campaigns", error, { workspaceId, locationId });
  }
}
