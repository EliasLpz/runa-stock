import { z } from "zod";
import { notifyQuotationApproved } from "@/entities/push/server";
import { approveQuotation } from "@/entities/quotation/server";
import { QUOTE_DENIED, quotationAction } from "../../_lib/access";

const handler = quotationAction({
  label: "POST /api/quotations/[id]/approve",
  body: z.object({
    workspaceId: z.string().min(1),
    units: z.record(z.string().max(64), z.array(z.string().min(1).max(128)).max(100)).default({}),
    /** Aprobar para entregar su ticket: sin faltantes y vigente. */
    deliverTicket: z.boolean().optional(),
  }),
  roles: ["admin", "ventas"],
  deniedMessage: QUOTE_DENIED,
  run: async (context, quotationId, body) => {
    const result = await approveQuotation(context.db, {
      workspaceId: body.workspaceId,
      quotationId,
      units: body.units,
      deliverTicket: body.deliverTicket,
      actorUid: context.uid,
      actorName: context.actorName,
    });
    // Aviso push (Ajustes 3): falla en silencio y no cambia la respuesta.
    await notifyQuotationApproved(context.db, body.workspaceId, quotationId, context.uid);
    return result;
  },
});

/**
 * Aprueba: se vuelve venta y descuenta inventario; si no alcanza, avisa y sigue (D-8.3). Para
 * entregar su ticket (`deliverTicket`) no sigue: debe alcanzar y estar vigente.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/quotations/[quotationId]/approve">,
) {
  return handler(request, (await context.params).quotationId);
}
