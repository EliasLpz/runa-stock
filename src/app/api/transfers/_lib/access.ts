import type { Firestore } from "firebase-admin/firestore";
import { roleAtLocation, type WorkspaceActor } from "@/entities/member/server";
import { loadTransferHeader } from "@/entities/transfer/server";

/** Asignar a puntos (§9.2): admin y ventas de la principal. */
export const ASSIGN_ROLES = ["admin" as const, "ventas" as const];
export const ASSIGN_DENIED = "Sólo admin o ventas de la bodega principal asignan a puntos";

/**
 * Quién toca una asignación ya enviada: admin u operaciones del punto destino (reciben y
 * devuelven) y, desde la principal, `mainRoles`.
 */
export function canHandleTransfer(
  workspaceId: string,
  transferId: string,
  mainRoles: Array<"admin" | "ventas" | "operaciones">,
) {
  return async (actor: WorkspaceActor, db: Firestore) => {
    const header = await loadTransferHeader(db, workspaceId, transferId);
    if (!header) return true; // que la operación responda 404
    const atBranch = roleAtLocation(actor, header.toLocationId);
    const atMain = roleAtLocation(actor, "main");
    return (
      atBranch === "admin" ||
      atBranch === "operaciones" ||
      (atMain !== null && mainRoles.includes(atMain))
    );
  };
}
