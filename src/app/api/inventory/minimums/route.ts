import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_LOW_STOCK_MIN } from "@/entities/inventory/model/low-stock";
import { roleAtLocation, type WorkspaceActor } from "@/entities/member/server";
import { guardInventory, inventoryErrorResponse } from "../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  locationId: z.string().min(1).max(120),
  productId: z.string().min(1).max(128),
  /** `null` = vuelve al de siempre; `0` = no avisar de este producto. */
  min: z.number().int().min(0).max(MAX_LOW_STOCK_MIN).nullable(),
});

/**
 * Mínimo de existencias de un producto en una ubicación (Fase 24, D-24.1): admin y ventas de esa
 * ubicación, los mismos que ponen su precio. Lo usan Inicio y los avisos de existencia baja.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, locationId, productId, min } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    module: null,
    flag: null,
    deniedMessage: "Sólo admin o ventas de esta ubicación cambian sus mínimos",
    authorize: async (actor: WorkspaceActor) => {
      const role = roleAtLocation(actor, locationId);
      return role === "admin" || role === "ventas";
    },
  });
  if (!guard.ok) return guard.response;
  const { db, actorName } = guard.context;
  try {
    const ref = db
      .collection("workspaces")
      .doc(workspaceId)
      .collection("stockAlertSettings")
      .doc(locationId);
    await db.runTransaction(async (transaction) => {
      const current = (await transaction.get(ref)).data();
      const minimums = { ...((current?.minimums as Record<string, number> | undefined) ?? {}) };
      if (min === null) delete minimums[productId];
      else minimums[productId] = min;
      transaction.set(ref, { minimums, updatedAt: Date.now(), updatedByName: actorName });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return inventoryErrorResponse("POST /api/inventory/minimums", error, {
      workspaceId,
      locationId,
    });
  }
}
