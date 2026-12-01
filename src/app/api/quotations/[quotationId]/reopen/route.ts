import { z } from "zod";
import { expireCheckout } from "@/entities/payment/server";
import { reopenQuotation } from "@/entities/quotation/server";
import { logger } from "@/shared/lib/logger";
import { quotationAction } from "../../_lib/access";

const handler = quotationAction({
  label: "POST /api/quotations/[id]/reopen",
  body: z.object({ workspaceId: z.string().min(1) }),
  roles: ["admin"],
  deniedMessage: "Sólo el admin descongela una cotización",
  run: async (context, quotationId, body) => {
    const result = await reopenQuotation(context.db, {
      workspaceId: body.workspaceId,
      quotationId,
      actorUid: context.uid,
      actorName: context.actorName,
    });
    // Fase 18: un borrador no se cobra; el enlace abierto se vence (si pagan igual, queda aviso).
    await expireCheckout(context.db, body.workspaceId, {
      kind: "quotation",
      id: quotationId,
    }).catch((error: unknown) =>
      logger.ignored("quotations.reopen.expireCheckout", error, "ya quedó en borrador"),
    );
    return result;
  },
});

/** Descongela (sólo admin): emitida o rechazada vuelve a borrador (D-8.1). */
export async function POST(
  request: Request,
  context: RouteContext<"/api/quotations/[quotationId]/reopen">,
) {
  return handler(request, (await context.params).quotationId);
}
