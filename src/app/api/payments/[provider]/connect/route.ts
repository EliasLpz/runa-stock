import { NextResponse } from "next/server";
import { z } from "zod";
import { locationExists } from "@/entities/payment-details/server";
import {
  canActorManagePayments,
  getPaymentProvider,
  isMercadoPagoConfigured,
  startConnect,
} from "@/entities/payment/server";
import { guardInventory } from "../../../inventory/_lib/guard";
import { paymentErrorResponse, providerOr404 } from "../../_lib/guard";
import { callbackUrl, platformBaseUrl, safeReturnTo } from "../../_lib/urls";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  locationId: z.string().min(1).max(120),
  returnTo: z.string().max(2000).nullable().optional(),
});

/**
 * Conectar la cuenta de cobro en línea de una ubicación (Fase 18, D-P3): sólo el admin de ESA
 * ubicación (el dueño en la principal; en un punto, su admin por acceso propio). Devuelve la URL de
 * autorización del proveedor con PKCE; el `state` vive 10 minutos.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/payments/[provider]/connect">,
) {
  const found = providerOr404((await context.params).provider);
  if (!found.ok) return found.response;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, locationId, returnTo } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    module: "storefront",
    flag: "enableOnlinePayments",
    deniedMessage: "Sólo el admin de esta ubicación conecta su cuenta de cobro",
    authorize: async (actor, db) =>
      actor.workspace.status === "active" &&
      canActorManagePayments(actor, locationId) &&
      (await locationExists(db, workspaceId, locationId)),
  });
  if (!guard.ok) return guard.response;
  const { db, actor, uid } = guard.context;
  // En local y con emuladores, sin credenciales de Mercado Pago se conecta el simulado (D-18.6):
  // así la pestaña Cobro y `seed:presentacion` se prueban sin cuentas reales.
  const provider =
    found.provider.id === "mercadopago" && !isMercadoPagoConfigured()
      ? (getPaymentProvider("fake") ?? found.provider)
      : found.provider;
  try {
    const fallback = `${platformBaseUrl()}/${actor.workspace.username}/cobro`;
    const result = await startConnect(db, {
      provider,
      workspaceId,
      locationId,
      uid,
      returnTo: await safeReturnTo(db, workspaceId, returnTo, fallback),
      redirectUri: callbackUrl(provider.id),
    });
    return NextResponse.json(result);
  } catch (error) {
    return paymentErrorResponse("POST /api/payments/[provider]/connect", error, {
      workspaceId,
    });
  }
}
