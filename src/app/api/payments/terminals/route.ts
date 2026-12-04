import { NextResponse } from "next/server";
import { z } from "zod";
import {
  canActorManagePayments,
  getPaymentProvider,
  linkTerminal,
  listAccountTerminals,
  unlinkTerminal,
} from "@/entities/payment/server";
import { guardInventory } from "../../inventory/_lib/guard";
import { paymentErrorResponse } from "../_lib/guard";

const base = { workspaceId: z.string().min(1), locationId: z.string().min(1).max(120) };
const bodySchema = z.discriminatedUnion("action", [
  z.object({ ...base, action: z.literal("list") }),
  z.object({ ...base, action: z.literal("link"), terminalId: z.string().min(1).max(120) }),
  z.object({ ...base, action: z.literal("unlink") }),
]);

/**
 * Terminal Point Smart de una ubicación (Fase 21, D-21.2 y D-21.3): buscar las de la cuenta
 * conectada, ligar una (la pone en modo punto de venta si hace falta) u olvidarla. Sólo el admin de
 * ESA ubicación, como conectar la cuenta (D-P3), con la bandera del cobro en línea.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const input = body.data;
  const guard = await guardInventory(request, input.workspaceId, [], {
    module: "storefront",
    flag: "enableOnlinePayments",
    deniedMessage: "Sólo el admin de esta ubicación configura su terminal",
    authorize: async (actor) => canActorManagePayments(actor, input.locationId),
  });
  if (!guard.ok) return guard.response;
  const { db, actorName } = guard.context;
  const where = { workspaceId: input.workspaceId, locationId: input.locationId };
  try {
    if (input.action === "list") {
      return NextResponse.json(
        await listAccountTerminals(db, { ...where, resolveProvider: getPaymentProvider }),
      );
    }
    if (input.action === "link") {
      return NextResponse.json(
        await linkTerminal(db, {
          ...where,
          terminalId: input.terminalId,
          resolveProvider: getPaymentProvider,
          actorName,
        }),
      );
    }
    return NextResponse.json(await unlinkTerminal(db, where));
  } catch (error) {
    return paymentErrorResponse("POST /api/payments/terminals", error, {
      ...where,
      action: input.action,
    });
  }
}
