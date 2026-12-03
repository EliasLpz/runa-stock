import { NextResponse } from "next/server";
import { z } from "zod";
import { getFeatureFlagsOnServer } from "@/entities/feature-flags/server";
import {
  parseFeatureOverrides,
  parseFeaturePilots,
} from "@/entities/feature-flags/model/feature-flags";
import {
  collectsOnOrder,
  createOrderCheckout,
  createOrderTicket,
  getPaymentProvider,
  prepareOrder,
} from "@/entities/payment/server";
import { notifyTicketCreated } from "@/entities/push/server";
import { fulfillmentChoiceSchema } from "@/entities/storefront/model/fulfillment";
import { STOREFRONT_CONDITIONS } from "@/entities/storefront/model/schema";
import { recordStoreMarketingConsent } from "@/entities/customer/server";
import { sendTicketCustomerEmail } from "@/entities/ticket/server";
import { MAX_TICKET_LINES, ticketInputSchema } from "@/entities/ticket/model/schema";
import { getAdminFirestore } from "@/shared/api/firebase-admin";
import { paymentErrorResponse } from "../../payments/_lib/guard";
import { customerReturnUrl, webhookUrl } from "../../payments/_lib/urls";

const ID = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/);

const bodySchema = z.object({
  workspaceId: ID,
  locationId: ID,
  // Acepta también los vacíos ya convertidos a `null` (la salida del mismo esquema).
  customer: z.preprocess(
    (value) =>
      value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value as Record<string, unknown>).map(([key, field]) => [
              key,
              field ?? "",
            ]),
          )
        : value,
    ticketInputSchema,
  ),
  lines: z
    .array(
      z.object({
        productId: ID,
        condition: z.enum(STOREFRONT_CONDITIONS),
        qty: z.number().int().min(1).max(1000),
      }),
    )
    .min(1)
    .max(MAX_TICKET_LINES),
  fulfillment: fulfillmentChoiceSchema.default({ method: "pickup" }),
});

/**
 * Pedido de la tienda por el servidor (Fase 18.4 y 18.5). Pública, como el alta anónima del
 * ticket, pero **no confía en nada**: precio de la vitrina, envío de la entrega de la tienda,
 * tienda abierta y bodega activa (las rutas `/api` no pasan por App Check; por eso todo se
 * recalcula aquí).
 *
 * - Sin cobro al pedir: levanta el ticket (con su entrega) y avisa como siempre.
 * - Con cobro al pedir (cuenta conectada y "al pedir"): no crea nada todavía; devuelve el enlace
 *   del proveedor y el pago aprobado crea la venta y el ticket (`applyPayment`).
 *
 * Envíos y cobro al pedir van con la bandera de cobro en línea de la bodega (D-18.9).
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const message = body.error.issues[0]?.message;
    return NextResponse.json({ error: message ?? "Petición inválida" }, { status: 400 });
  }
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: "Servidor sin credenciales" }, { status: 503 });
  const { workspaceId, locationId } = body.data;
  try {
    const workspace = (await db.collection("workspaces").doc(workspaceId).get()).data();
    if (!workspace) return NextResponse.json({ error: "La tienda no existe" }, { status: 404 });
    const flags = await getFeatureFlagsOnServer({
      featureOverrides: parseFeatureOverrides(workspace.featureOverrides),
      featurePilots: parseFeaturePilots(workspace.featurePilots),
    });
    if (flags && !flags.enableStorefronts) {
      return NextResponse.json({ error: "La tienda no existe" }, { status: 404 });
    }
    // Fase 25 (D-25.3): promociones por correo, sólo con correo. Nunca tumba el pedido.
    const customer = body.data.customer;
    if (customer.marketingOptIn && customer.customerEmail) {
      await recordStoreMarketingConsent(db, {
        workspaceId,
        locationId,
        name: customer.customerName,
        phone: customer.customerPhone,
        email: customer.customerEmail,
      });
    }
    const online = Boolean(flags?.enableOnlinePayments);
    const prepared = await prepareOrder(db, body.data, { deliveryAllowed: online });
    const collect = online
      ? await collectsOnOrder(db, workspaceId, locationId, getPaymentProvider)
      : null;

    if (!collect) {
      const { ticketId } = await createOrderTicket(db, { request: body.data, prepared });
      await Promise.all([
        notifyTicketCreated(db, workspaceId, ticketId),
        sendTicketCustomerEmail(db, workspaceId, ticketId, "received"),
      ]);
      return NextResponse.json({ ticketId, checkoutUrl: null });
    }

    const slug = String(workspace.username ?? workspaceId);
    const checkout = await createOrderCheckout(db, {
      request: body.data,
      prepared,
      provider: collect.provider,
      acceptDelayed: collect.acceptDelayed,
      minCents: collect.minCents,
      notificationUrl: (provider, location) => webhookUrl(provider, workspaceId, location),
      backUrl: (ticketId) => customerReturnUrl(db, { workspaceId, slug, ticketId }),
    });
    return NextResponse.json({
      ticketId: checkout.ticketId,
      checkoutUrl: checkout.url,
      amountCents: checkout.amountCents,
    });
  } catch (error) {
    return paymentErrorResponse("POST /api/storefront/order", error, { workspaceId });
  }
}
