import { z } from "zod";
import { addQuotationPayment, quotationPaymentInputSchema } from "@/entities/quotation/server";
import { quotationAction } from "../../_lib/access";

const handler = quotationAction({
  label: "POST /api/quotations/[id]/payments",
  body: quotationPaymentInputSchema.extend({ workspaceId: z.string().min(1) }),
  roles: ["admin", "ventas"],
  deniedMessage: "Sólo admin o ventas de esa ubicación cobran",
  run: (context, quotationId, body) =>
    addQuotationPayment(context.db, {
      workspaceId: body.workspaceId,
      quotationId,
      amountCents: body.amountCents,
      method: body.method,
      reference: body.reference,
      actorUid: context.uid,
      actorName: context.actorName,
    }),
});

/** Anticipo (emitida) o abono a su venta (aprobada), D-8.4. */
export async function POST(
  request: Request,
  context: RouteContext<"/api/quotations/[quotationId]/payments">,
) {
  return handler(request, (await context.params).quotationId);
}
