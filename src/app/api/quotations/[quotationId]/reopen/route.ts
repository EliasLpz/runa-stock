import { z } from "zod";
import { reopenQuotation } from "@/entities/quotation/server";
import { quotationAction } from "../../_lib/access";

const handler = quotationAction({
  label: "POST /api/quotations/[id]/reopen",
  body: z.object({ workspaceId: z.string().min(1) }),
  roles: ["admin"],
  deniedMessage: "Sólo el admin descongela una cotización",
  run: (context, quotationId, body) =>
    reopenQuotation(context.db, {
      workspaceId: body.workspaceId,
      quotationId,
      actorUid: context.uid,
      actorName: context.actorName,
    }),
});

/** Descongela (sólo admin): emitida o rechazada vuelve a borrador (D-8.1). */
export async function POST(
  request: Request,
  context: RouteContext<"/api/quotations/[quotationId]/reopen">,
) {
  return handler(request, (await context.params).quotationId);
}
