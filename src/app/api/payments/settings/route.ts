import { NextResponse } from "next/server";
import { z } from "zod";
import { COLLECT_AT, MAX_MIN_ORDER_CENTS } from "@/entities/payment/model/account";
import { MIN_ONLINE_CENTS } from "@/entities/payment/model/intent";
import { canActorManagePayments, savePaymentSettings } from "@/entities/payment/server";
import { guardInventory } from "../../inventory/_lib/guard";
import { paymentErrorResponse } from "../_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  locationId: z.string().min(1).max(120),
  collectAt: z.enum(COLLECT_AT),
  acceptDelayed: z.boolean(),
  /** Pedido mínimo al pedir (centavos, sin envío); `null` = el piso de $10. */
  minOrderCents: z
    .number()
    .int()
    .min(MIN_ONLINE_CENTS, "El pedido mínimo no puede ser menor a $10")
    .max(MAX_MIN_ORDER_CENTS, "El pedido mínimo es demasiado alto")
    .nullable()
    .optional(),
});

/**
 * Pestaña Cobro (Fase 18.5): "¿Cuándo se cobra?" y "Aceptar OXXO y efectivo" de la cuenta de una
 * ubicación. Sólo su admin (D-P3), con la bandera de cobro en línea.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json(
      { error: body.error.issues[0]?.message ?? "Petición inválida" },
      { status: 400 },
    );
  }
  const { workspaceId, locationId, collectAt, acceptDelayed, minOrderCents } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    module: "storefront",
    flag: "enableOnlinePayments",
    deniedMessage: "Sólo el admin de esta ubicación decide cómo cobra en línea",
    authorize: async (actor) => canActorManagePayments(actor, locationId),
  });
  if (!guard.ok) return guard.response;
  try {
    return NextResponse.json(
      await savePaymentSettings(guard.context.db, {
        workspaceId,
        locationId,
        collectAt,
        acceptDelayed,
        minOrderCents,
        actorName: guard.context.actorName,
      }),
    );
  } catch (error) {
    return paymentErrorResponse("POST /api/payments/settings", error, { workspaceId });
  }
}
