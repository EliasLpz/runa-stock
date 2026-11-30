import { z } from "zod";
import { quotationInputSchema, saveQuotation } from "@/entities/quotation/server";
import { QUOTE_DENIED, quotationAction } from "../_lib/access";

const handler = quotationAction({
  label: "POST /api/quotations/[id]",
  body: z.object({ workspaceId: z.string().min(1), quotation: quotationInputSchema }),
  roles: ["admin", "ventas"],
  deniedMessage: QUOTE_DENIED,
  run: (context, quotationId, body) =>
    saveQuotation(context.db, {
      workspaceId: body.workspaceId,
      quotationId,
      quotation: body.quotation,
      actorUid: context.uid,
      actorName: context.actorName,
    }),
});

/** Guarda el borrador (sólo un borrador se edita). */
export async function POST(
  request: Request,
  context: RouteContext<"/api/quotations/[quotationId]">,
) {
  return handler(request, (await context.params).quotationId);
}
