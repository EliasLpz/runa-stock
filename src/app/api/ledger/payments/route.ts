import { NextResponse } from "next/server";
import { z } from "zod";
import { LEDGER_PAYMENT_METHODS } from "@/entities/ledger/model/schema";
import { recordBranchPayment } from "@/entities/ledger/server";
import { guardInventory, inventoryErrorResponse } from "../../inventory/_lib/guard";
import { optionalNotes } from "../../inventory/_lib/schemas";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  branchId: z.string().min(1).max(128),
  amountCents: z.number().int().min(1).max(10_000_000_000),
  method: z.enum(LEDGER_PAYMENT_METHODS),
  note: optionalNotes,
});

/** Abono de un punto a su cuenta (D-9.3): sólo el admin de la principal. */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, ["admin"], {
    module: "ledger",
    flag: "enableBranchLedger",
    deniedMessage: "Sólo el admin de la bodega principal registra pagos",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await recordBranchPayment(guard.context.db, {
      ...body.data,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return inventoryErrorResponse("POST /api/ledger/payments", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
