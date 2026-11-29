import { z } from "zod";
import { approveQuotation } from "@/entities/quotation/server";
import { QUOTE_DENIED, quotationAction } from "../../_lib/access";

const handler = quotationAction({
  label: "POST /api/quotations/[id]/approve",
  body: z.object({
    workspaceId: z.string().min(1),
    units: z.record(z.string().max(64), z.array(z.string().min(1).max(128)).max(100)).default({}),
  }),
  roles: ["admin", "ventas"],
  deniedMessage: QUOTE_DENIED,
  run: (context, quotationId, body) =>
    approveQuotation(context.db, {
      workspaceId: body.workspaceId,
      quotationId,
      units: body.units,
      actorUid: context.uid,
      actorName: context.actorName,
    }),
});

/** Aprueba: se vuelve venta y descuenta inventario; si no alcanza, avisa y sigue (D-8.3). */
export async function POST(
  request: Request,
  context: RouteContext<"/api/quotations/[quotationId]/approve">,
) {
  return handler(request, (await context.params).quotationId);
}
