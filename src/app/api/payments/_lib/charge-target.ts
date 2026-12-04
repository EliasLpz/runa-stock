import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { roleAtLocation } from "@/entities/member/server";
import { loadChargeTarget, type ChargeTarget } from "@/entities/payment/server";
import { guardInventory, type InventoryContext } from "../../inventory/_lib/guard";

export const chargeTargetSchema = z.object({
  kind: z.enum(["sale", "quotation"]),
  id: z.string().min(1).max(128),
});

/**
 * Quién cobra una venta o cotización en mostrador o en línea (Fases 18 y 21): admin o ventas de la
 * ubicación del documento, con la bandera del cobro en línea y el módulo abierto. 404 si no existe.
 */
export async function guardChargeTarget(
  request: Request,
  workspaceId: string,
  target: z.infer<typeof chargeTargetSchema>,
): Promise<
  | { ok: true; context: InventoryContext; charge: ChargeTarget }
  | { ok: false; response: NextResponse }
> {
  let charge: ChargeTarget | null = null;
  const guard = await guardInventory(request, workspaceId, [], {
    module: target.kind === "sale" ? "sales" : "quotations",
    flag: "enableOnlinePayments",
    deniedMessage: "Sólo admin o ventas de esta ubicación cobran aquí",
    authorize: async (actor, db) => {
      charge = await loadChargeTarget(db, workspaceId, target);
      if (!charge) return true; // que responda 404 abajo
      const role = roleAtLocation(actor, charge.locationId);
      return actor.workspace.status === "active" && (role === "admin" || role === "ventas");
    },
  });
  if (!guard.ok) return guard;
  const found = charge as ChargeTarget | null;
  if (!found) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: target.kind === "sale" ? "La venta no existe" : "La cotización no existe" },
        { status: 404 },
      ),
    };
  }
  return { ok: true, context: guard.context, charge: found };
}
