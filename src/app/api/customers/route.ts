import { NextResponse } from "next/server";
import { z } from "zod";
import { customerInputSchema } from "@/entities/customer/model/schema";
import { registerCustomer } from "@/entities/customer/server";
import { roleAtLocation } from "@/entities/member/server";
import { guardInventory, inventoryErrorResponse } from "../inventory/_lib/guard";

const bodySchema = z.object({
  workspaceId: z.string().min(1),
  locationId: z.string().min(1).max(128),
  personId: z.string().min(1).max(128).nullable().default(null),
  // `preferred` (Fase 27) es opcional para quien da de alta sin él (la tienda, versiones de antes).
  input: customerInputSchema.extend({ preferred: z.boolean().default(false) }),
});

const DENIED = "Sólo admin o ventas de esta ubicación dan de alta clientes";

/**
 * Alta de un cliente en una ubicación (séptima tanda). Admin y ventas de esa ubicación; elegir la
 * ficha del Directorio a mano (`personId`) es sólo del admin de la principal, que es quien lo ve.
 * Un teléfono que ya es de alguien suma la ubicación a esa ficha en vez de duplicarla.
 */
export async function POST(request: Request) {
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId, locationId, personId, input } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    module: "customers",
    flag: null,
    deniedMessage: personId ? "Sólo el admin de la bodega principal usa el Directorio" : DENIED,
    // El admin de la principal da de alta en cualquier ubicación, como desde el Directorio.
    authorize: async (actor) => {
      const mainAdmin = roleAtLocation(actor, "main") === "admin";
      if (personId) return mainAdmin;
      const role = roleAtLocation(actor, locationId);
      return mainAdmin || role === "admin" || role === "ventas";
    },
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await registerCustomer(guard.context.db, {
      workspaceId,
      locationId,
      personId,
      input,
      actorUid: guard.context.uid,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return inventoryErrorResponse("POST /api/customers", error, { workspaceId, locationId });
  }
}
