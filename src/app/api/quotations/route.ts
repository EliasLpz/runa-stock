import { NextResponse } from "next/server";
import { z } from "zod";
import { quotationInputSchema, saveQuotation } from "@/entities/quotation/server";
import { guardInventory, inventoryErrorResponse } from "../inventory/_lib/guard";
import { canQuoteAt, QUOTE_DENIED } from "./_lib/access";

const bodySchema = z.object({ workspaceId: z.string().min(1), quotation: quotationInputSchema });

/** Borrador nuevo de cotización en la ubicación activa (D-8.1, D-8.2). */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const message = body.error.issues[0]?.message;
    return NextResponse.json({ error: message ?? "Petición inválida" }, { status: 400 });
  }
  const guard = await guardInventory(request, body.data.workspaceId, [], {
    module: "quotations",
    flag: "enableQuotations",
    deniedMessage: QUOTE_DENIED,
    authorize: canQuoteAt(body.data.quotation.locationId),
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await saveQuotation(guard.context.db, {
      workspaceId: body.data.workspaceId,
      quotationId: null,
      quotation: body.data.quotation,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return inventoryErrorResponse("POST /api/quotations", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
