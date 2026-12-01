import { z } from "zod";
import { expireCheckout } from "@/entities/payment/server";
import { rejectQuotation } from "@/entities/quotation/server";
import { logger } from "@/shared/lib/logger";
import { QUOTE_DENIED, quotationAction } from "../../_lib/access";

const handler = quotationAction({
  label: "POST /api/quotations/[id]/reject",
  body: z.object({
    workspaceId: z.string().min(1),
    reason: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .default(null)
      .transform((value) => value || null),
  }),
  roles: ["admin", "ventas"],
  deniedMessage: QUOTE_DENIED,
  run: async (context, quotationId, body) => {
    const result = await rejectQuotation(context.db, {
      workspaceId: body.workspaceId,
      quotationId,
      reason: body.reason,
      actorUid: context.uid,
      actorName: context.actorName,
    });
    // Fase 18: un enlace de cobro abierto se vence (si pagan igual, queda con aviso).
    await expireCheckout(context.db, body.workspaceId, {
      kind: "quotation",
      id: quotationId,
    }).catch((error: unknown) =>
      logger.ignored("quotations.reject.expireCheckout", error, "ya quedó rechazada"),
    );
    return result;
  },
});

/** Marca rechazada una cotización emitida (terminal). */
export async function POST(
  request: Request,
  context: RouteContext<"/api/quotations/[quotationId]/reject">,
) {
  return handler(request, (await context.params).quotationId);
}
