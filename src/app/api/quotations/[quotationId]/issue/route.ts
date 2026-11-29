import { z } from "zod";
import { issueQuotation } from "@/entities/quotation/server";
import { QUOTE_DENIED, quotationAction } from "../../_lib/access";

const handler = quotationAction({
  label: "POST /api/quotations/[id]/issue",
  body: z.object({ workspaceId: z.string().min(1) }),
  roles: ["admin", "ventas"],
  deniedMessage: QUOTE_DENIED,
  run: (context, quotationId, body) =>
    issueQuotation(context.db, {
      workspaceId: body.workspaceId,
      quotationId,
      actorUid: context.uid,
      actorName: context.actorName,
    }),
});

/** Emite el borrador: queda congelado y corre su vigencia (D-8.1). */
export async function POST(
  request: Request,
  context: RouteContext<"/api/quotations/[quotationId]/issue">,
) {
  return handler(request, (await context.params).quotationId);
}
