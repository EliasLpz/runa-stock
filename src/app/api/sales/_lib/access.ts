import type { Firestore } from "firebase-admin/firestore";
import { roleAtLocation, type WorkspaceActor } from "@/entities/member/server";
import { loadSaleHeader } from "@/entities/sale/server";

/** Vender (§9.2): admin y ventas de la ubicación donde se vende. */
export const SELL_DENIED = "Sólo admin o ventas de esta ubicación venden aquí";

export function canSellAt(locationId: string) {
  return async (actor: WorkspaceActor) => {
    const role = roleAtLocation(actor, locationId);
    return role === "admin" || role === "ventas";
  };
}

/**
 * Quién toca una venta ya hecha: `roles` de la ubicación de la venta o el admin de la principal.
 * Cancelar es sólo de admins (D-7.7); abonar, de quien vende ahí.
 */
export function canHandleSale(
  workspaceId: string,
  saleId: string,
  roles: Array<"admin" | "ventas">,
) {
  return async (actor: WorkspaceActor, db: Firestore) => {
    const header = await loadSaleHeader(db, workspaceId, saleId);
    if (!header) return true; // que la operación responda 404
    const role = roleAtLocation(actor, header.locationId);
    return (
      (role !== null && (roles as string[]).includes(role)) ||
      roleAtLocation(actor, "main") === "admin"
    );
  };
}
