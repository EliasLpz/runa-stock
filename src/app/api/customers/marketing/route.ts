import { NextResponse } from "next/server";
import { z } from "zod";
import { setTeamMarketingConsent } from "@/entities/customer/server";
import { roleAtLocation } from "@/entities/member/server";
import { guardInventory, inventoryErrorResponse } from "../../inventory/_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  linkId: z
    .string()
    .min(3)
    .max(260)
    .regex(/^[^/]+__[^/]+$/),
  optIn: z.boolean(),
});

/**
 * Promociones por correo de un cliente (Fase 25, D-25.3): admin y ventas de su ubicación (y el admin
 * de la principal) las prenden cuando el cliente se lo pidió, o las apagan. Quien se dio de baja él
 * mismo no vuelve por aquí (lo revisa `setTeamMarketingConsent`).
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, linkId, optIn } = body.data;
  const locationId = linkId.split("__")[0] ?? "";
  const guard = await guardInventory(request, workspaceId, [], {
    module: "customers",
    flag: null,
    deniedMessage: "Sólo admin o ventas de esta ubicación cambian las promociones de un cliente",
    authorize: async (actor) => {
      const role = roleAtLocation(actor, locationId);
      return roleAtLocation(actor, "main") === "admin" || role === "admin" || role === "ventas";
    },
  });
  if (!guard.ok) return guard.response;
  try {
    return NextResponse.json(
      await setTeamMarketingConsent(guard.context.db, { workspaceId, linkId, optIn }),
    );
  } catch (error) {
    return inventoryErrorResponse("POST /api/customers/marketing", error, { workspaceId, linkId });
  }
}
