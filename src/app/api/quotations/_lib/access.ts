import { NextResponse } from "next/server";
import type { Firestore } from "firebase-admin/firestore";
import type { z } from "zod";
import { roleAtLocation, type WorkspaceActor } from "@/entities/member/server";
import { loadQuotationHeader } from "@/entities/quotation/server";
import {
  guardInventory,
  inventoryErrorResponse,
  type InventoryContext,
} from "../../inventory/_lib/guard";

/** Cotizar (§9.2): admin y ventas de la ubicación. */
export const QUOTE_DENIED = "Sólo admin o ventas de esta ubicación cotizan aquí";

export function canQuoteAt(locationId: string) {
  return async (actor: WorkspaceActor) => {
    const role = roleAtLocation(actor, locationId);
    return role === "admin" || role === "ventas";
  };
}

/**
 * Quién toca una cotización: `roles` de su ubicación (no el admin de la principal). Descongelar es
 * sólo de admins (D-8.1); lo demás, de quien cotiza ahí.
 */
export function canHandleQuotation(
  workspaceId: string,
  quotationId: string,
  roles: Array<"admin" | "ventas">,
) {
  return async (actor: WorkspaceActor, db: Firestore) => {
    const header = await loadQuotationHeader(db, workspaceId, quotationId);
    if (!header) return true; // que la operación responda 404
    const role = roleAtLocation(actor, header.locationId);
    // Cada ubicación opera lo suyo (Elias, 1-dic-2026): el admin de la principal ve las de los
    // puntos en Reportes, pero no las cancela, cobra, aprueba ni rechaza. El dueño sí (es admin
    // en todas).
    return role !== null && (roles as string[]).includes(role);
  };
}

/**
 * Arma el `POST` de una acción sobre una cotización: valida el cuerpo, la bandera y el rol, y
 * traduce los `InventoryError` a respuestas.
 */
export function quotationAction<Body extends { workspaceId: string }, Result>(options: {
  label: string;
  body: z.ZodType<Body, z.ZodTypeDef, unknown>;
  roles: Array<"admin" | "ventas">;
  deniedMessage: string;
  run: (context: InventoryContext, quotationId: string, body: Body) => Promise<Result>;
}) {
  return async (request: Request, quotationId: string) => {
    const body = options.body.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      const message = body.error.issues[0]?.message;
      return NextResponse.json({ error: message ?? "Petición inválida" }, { status: 400 });
    }
    const guard = await guardInventory(request, body.data.workspaceId, [], {
      module: "quotations",
      flag: "enableQuotations",
      deniedMessage: options.deniedMessage,
      authorize: canHandleQuotation(body.data.workspaceId, quotationId, options.roles),
    });
    if (!guard.ok) return guard.response;
    try {
      return NextResponse.json(await options.run(guard.context, quotationId, body.data));
    } catch (error) {
      return inventoryErrorResponse(options.label, error, {
        workspaceId: body.data.workspaceId,
        quotationId,
      });
    }
  };
}
