import { NextResponse } from "next/server";
import { z } from "zod";
import { canActorManagePayments, disconnectAccount } from "@/entities/payment/server";
import { guardInventory } from "../../../inventory/_lib/guard";
import { paymentErrorResponse, providerOr404 } from "../../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  locationId: z.string().min(1).max(120),
});

/**
 * Desconectar la cuenta de cobro de una ubicación (D-P3): sólo su admin. Archiva la cuenta, borra
 * los secretos y la tienda deja de cobrar en línea. No pide la bandera: cortar una conexión siempre
 * se puede, también cuando la bodega ya salió del piloto.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/payments/[provider]/disconnect">,
) {
  const found = providerOr404((await context.params).provider);
  if (!found.ok) return found.response;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, locationId } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    module: "storefront",
    flag: null,
    deniedMessage: "Sólo el admin de esta ubicación desconecta su cuenta de cobro",
    authorize: async (actor) => canActorManagePayments(actor, locationId),
  });
  if (!guard.ok) return guard.response;
  try {
    return NextResponse.json(
      await disconnectAccount(guard.context.db, { workspaceId, locationId, reason: "manual" }),
    );
  } catch (error) {
    return paymentErrorResponse("POST /api/payments/[provider]/disconnect", error, {
      workspaceId,
    });
  }
}
