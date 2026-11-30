import { z } from "zod";
import { rejectQuotation } from "@/entities/quotation/server";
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
  run: (context, quotationId, body) =>
    rejectQuotation(context.db, {
      workspaceId: body.workspaceId,
      quotationId,
      reason: body.reason,
      actorUid: context.uid,
      actorName: context.actorName,
    }),
});

/** Marca rechazada una cotización emitida (terminal). */
export async function POST(
  request: Request,
  context: RouteContext<"/api/quotations/[quotationId]/reject">,
) {
  return handler(request, (await context.params).quotationId);
}
