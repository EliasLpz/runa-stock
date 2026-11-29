import type { Firestore } from "firebase-admin/firestore";
import { roleAtLocation, type WorkspaceActor } from "@/entities/member/server";
import { loadTransferHeader } from "@/entities/transfer/server";

/** Asignar a puntos (§9.2): admin y ventas de la principal. */
export const ASSIGN_ROLES = ["admin" as const, "ventas" as const];
export const ASSIGN_DENIED = "Sólo admin o ventas de la bodega principal asignan a puntos";

/**
 * Quién recibe, rechaza o devuelve una asignación ya enviada: sólo el punto destino (su admin u
 * operaciones). La principal no, aunque sea admin (Ajustes 4): si no, la bodega podría dar por
 * recibido lo que nunca llegó. El dueño es admin en todo, pero la interfaz sólo se lo ofrece
 * cuando tiene activo ese punto.
 */
export function canHandleTransfer(workspaceId: string, transferId: string) {
  return async (actor: WorkspaceActor, db: Firestore) => {
    const header = await loadTransferHeader(db, workspaceId, transferId);
    if (!header) return true; // que la operación responda 404
    const atBranch = roleAtLocation(actor, header.toLocationId);
    return atBranch === "admin" || atBranch === "operaciones";
  };
}
