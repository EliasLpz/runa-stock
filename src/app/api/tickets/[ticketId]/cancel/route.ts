import { NextResponse } from "next/server";
import { z } from "zod";
import { roleAtLocation } from "@/entities/member/server";
import { cancelTicket, sendTicketCustomerEmail, ticketRef } from "@/entities/ticket/server";
import { guardInventory, inventoryErrorResponse } from "../../../inventory/_lib/guard";

const bodySchema = z.object({ workspaceId: z.string().min(1) });

/**
 * Cancela un ticket de la tienda que va con cotización (la rechaza en la misma transacción). Los
 * que no llevan nada ligado se cancelan desde el tablero (reglas). Lo hace quien vende en la
 * ubicación del ticket o el admin de la principal, como en `firestore.rules`.
 */
export async function POST(
  request: Request,
  context: RouteContext<"/api/tickets/[ticketId]/cancel">,
) {
  const { ticketId } = await context.params;
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  const { workspaceId } = body.data;
  const guard = await guardInventory(request, workspaceId, [], {
    flag: "enableStorefronts",
    deniedMessage: "Sólo admin o ventas de la ubicación del ticket lo cancelan",
    authorize: async (actor, db) => {
      const ticket = (await ticketRef(db, workspaceId, ticketId).get()).data();
      if (!ticket) return true; // que la operación responda 404
      const role = roleAtLocation(actor, String(ticket.locationId));
      return role === "admin" || role === "ventas" || roleAtLocation(actor, "main") === "admin";
    },
  });
  if (!guard.ok) return guard.response;
  try {
    const result = await cancelTicket(guard.context.db, {
      workspaceId,
      ticketId,
      actorName: guard.context.actorName,
    });
    // Fase 2: si el cliente dejó correo, se le avisa (una vez; nunca tumba la cancelación).
    await sendTicketCustomerEmail(guard.context.db, workspaceId, ticketId, "cancelled");
    return NextResponse.json(result);
  } catch (error) {
    return inventoryErrorResponse("POST /api/tickets/[id]/cancel", error, {
      workspaceId,
      ticketId,
    });
  }
}
