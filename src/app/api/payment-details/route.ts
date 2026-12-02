import { NextResponse } from "next/server";
import { z } from "zod";
import {
  canActorEditPaymentDetails,
  locationExists,
  paymentDetailsInputSchema,
  savePaymentDetails,
} from "@/entities/payment-details/server";
import { guardInventory, inventoryErrorResponse } from "../inventory/_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  locationId: z.string().min(1).max(120),
  details: paymentDetailsInputSchema,
});

/**
 * Guarda los datos de pago de una ubicación (Fase 17, D-17.2): sólo el admin de esa ubicación (en
 * un punto, por acceso propio; ni el dueño ni el admin de la principal). La CLABE se revisa aquí
 * con su verificador antes de escribir.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const message = body.error.issues[0]?.message;
    return NextResponse.json({ error: message ?? "Petición inválida" }, { status: 400 });
  }
  const { workspaceId, locationId, details } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    module: "storefront",
    flag: "enablePaymentDetails",
    deniedMessage: "Sólo el admin de esta ubicación pone sus datos de pago",
    authorize: async (actor, db) =>
      canActorEditPaymentDetails(actor, locationId) &&
      (await locationExists(db, workspaceId, locationId)),
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await savePaymentDetails(guard.context.db, {
      workspaceId,
      locationId,
      details,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/payment-details", error, { workspaceId });
  }
}
