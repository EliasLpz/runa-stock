import { NextResponse } from "next/server";
import { z } from "zod";
import { roleAtLocation } from "@/entities/member/server";
import {
  createCheckout,
  getPaymentProvider,
  loadChargeTarget,
  type ChargeTarget,
} from "@/entities/payment/server";
import { guardInventory } from "../../inventory/_lib/guard";
import { paymentErrorResponse } from "../_lib/guard";
import { customerReturnUrl, webhookUrl } from "../_lib/urls";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  target: z.object({ kind: z.enum(["sale", "quotation"]), id: z.string().min(1).max(128) }),
  /** Menos que el saldo para un anticipo (D-P13); vacío = todo el saldo. */
  amountCents: z.number().int().min(1).max(10_000_000_000).nullable().optional(),
});

/**
 * "Cobrar en línea" (Fase 18, D-P8): genera el enlace de pago por el saldo de una venta o
 * cotización de la ubicación, con la cuenta conectada de esa ubicación. Admin y ventas de ahí
 * (cada ubicación opera lo suyo). Bandera apagada para la bodega = 404; el webhook sigue.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, target, amountCents } = body.data;
  let charge: ChargeTarget | null = null;
  const guard = await guardInventory(request, workspaceId, [], {
    module: target.kind === "sale" ? "sales" : "quotations",
    flag: "enableOnlinePayments",
    deniedMessage: "Sólo admin o ventas de esta ubicación cobran aquí",
    authorize: async (actor, db) => {
      charge = await loadChargeTarget(db, workspaceId, target);
      if (!charge) return true; // que responda 404 abajo
      const role = roleAtLocation(actor, charge.locationId);
      return actor.workspace.status === "active" && (role === "admin" || role === "ventas");
    },
  });
  if (!guard.ok) return guard.response;
  const found = charge as ChargeTarget | null;
  if (!found) {
    return NextResponse.json(
      { error: target.kind === "sale" ? "La venta no existe" : "La cotización no existe" },
      { status: 404 },
    );
  }
  const { db, actor, actorName } = guard.context;
  const slug = actor.workspace.username;
  const backUrl = await customerReturnUrl(db, {
    workspaceId,
    slug,
    ticketId: found.ticketId,
  });
  try {
    const result = await createCheckout(db, {
      workspaceId,
      target: found,
      amountCents: amountCents ?? null,
      resolveProvider: getPaymentProvider,
      notificationUrl: (provider, locationId) => webhookUrl(provider, workspaceId, locationId),
      backUrl,
      title: `${found.kind === "sale" ? "Venta" : "Cotización"} ${found.folio} · ${actor.workspace.name}`,
      actorName,
    });
    return NextResponse.json(result);
  } catch (error) {
    return paymentErrorResponse("POST /api/payments/checkout", error, { workspaceId });
  }
}
