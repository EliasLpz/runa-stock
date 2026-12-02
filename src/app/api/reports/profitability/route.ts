import { NextResponse } from "next/server";
import { z } from "zod";
import { isMainAdmin } from "@/entities/member/server";
import { buildProfitabilityReport } from "@/entities/profitability/server";
import { guardInventory, inventoryErrorResponse } from "../../inventory/_lib/guard";

const bodySchema = z.object({ workspaceId: z.string().min(1) });

/**
 * Rentabilidad por compra, lote y producto (Fase 10). Lleva costos: sólo el dueño o el admin de
 * la bodega principal. Sólo lee.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const guard = await guardInventory(request, body.data.workspaceId, [], {
    module: "reports",
    flag: null,
    deniedMessage: "Sólo el admin de la bodega principal ve la rentabilidad",
    authorize: async (actor) => isMainAdmin(actor),
  });
  if (!guard.ok) return guard.response;
  try {
    return NextResponse.json(
      await buildProfitabilityReport(guard.context.db, body.data.workspaceId),
    );
  } catch (error) {
    return inventoryErrorResponse("POST /api/reports/profitability", error, {
      workspaceId: body.data.workspaceId,
    });
  }
}
