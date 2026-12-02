import { NextResponse } from "next/server";
import { z } from "zod";
import { recordBranchAdjustment } from "@/entities/ledger/server";
import { guardInventory, inventoryErrorResponse } from "../../inventory/_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  branchId: z.string().min(1).max(128),
  /** Positivo: el punto debe más. Negativo: a su favor. */
  amountCents: z
    .number()
    .int()
    .min(-10_000_000_000)
    .max(10_000_000_000)
    .refine((value) => value !== 0, "El ajuste no puede ser $0"),
  reason: z.string().trim().min(1, "Escribe el motivo").max(500),
});

/** Ajuste con motivo a la cuenta de un punto (D-9.1): sólo el admin de la principal. */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, ["admin"], {
    module: "ledger",
    flag: "enableBranchLedger",
    deniedMessage: "Sólo el admin de la bodega principal ajusta cuentas",
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await recordBranchAdjustment(guard.context.db, {
      ...body.data,
      actorUid: guard.context.uid,
      actorName: guard.context.actorName,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return inventoryErrorResponse("POST /api/ledger/adjustments", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
