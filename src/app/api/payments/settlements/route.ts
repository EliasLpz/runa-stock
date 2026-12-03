import { NextResponse } from "next/server";
import { z } from "zod";
import { SETTLEMENT_PERIODS, type SettlementPeriod } from "@/entities/payment/model/settlement";
import {
  canActorManagePayments,
  getPaymentProvider,
  processSettlementReport,
  requestSettlementReport,
} from "@/entities/payment/server";
import { guardInventory } from "../../inventory/_lib/guard";
import { paymentErrorResponse } from "../_lib/guard";

const base = { workspaceId: z.string().min(1), locationId: z.string().min(1).max(120) };
const bodySchema = z.discriminatedUnion("action", [
  z.object({
    ...base,
    action: z.literal("request"),
    days: z
      .number()
      .int()
      .refine((days) => (SETTLEMENT_PERIODS as readonly number[]).includes(days)),
  }),
  z.object({ ...base, action: z.literal("check") }),
]);

/**
 * Depósitos y comisiones (Fase 22, D-22.4 a D-22.6): pedir a Mercado Pago el reporte de dinero
 * liberado de la cuenta de una ubicación y, cuando esté, guardarlo casado con sus ventas. Sólo el
 * admin de ESA ubicación (como la cuenta, D-P3), con la bandera del cobro en línea.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const input = body.data;
  const guard = await guardInventory(request, input.workspaceId, [], {
    module: "storefront",
    flag: "enableOnlinePayments",
    deniedMessage: "Sólo el admin de esta ubicación ve sus depósitos",
    authorize: async (actor) => canActorManagePayments(actor, input.locationId),
  });
  if (!guard.ok) return guard.response;
  const { db, actorName } = guard.context;
  const where = { workspaceId: input.workspaceId, locationId: input.locationId };
  try {
    if (input.action === "request") {
      return NextResponse.json(
        await requestSettlementReport(db, {
          ...where,
          days: input.days as SettlementPeriod,
          resolveProvider: getPaymentProvider,
          actorName,
        }),
      );
    }
    return NextResponse.json(
      await processSettlementReport(db, { ...where, resolveProvider: getPaymentProvider }),
    );
  } catch (error) {
    return paymentErrorResponse("POST /api/payments/settlements", error, {
      ...where,
      action: input.action,
    });
  }
}
