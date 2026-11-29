import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import {
  nextWorkspaceStatus,
  WORKSPACE_STATUSES,
  type WorkspaceStatus,
  type WorkspaceStatusAction,
} from "./model/schema";

/**
 * Punto de entrada **sólo de servidor** (FIX-2018): nada de aquí importa el SDK de cliente.
 */
export { nextWorkspaceStatus, WORKSPACE_STATUS_ACTIONS, WORKSPACE_STATUSES } from "./model/schema";
export type { WorkspaceStatus, WorkspaceStatusAction } from "./model/schema";

/** Firestore admite 500 escrituras por batch; se deja margen. */
const BATCH_LIMIT = 450;

export type WorkspaceStatusChangeResult =
  | { ok: true; status: WorkspaceStatus; membersUpdated: number }
  | { ok: false; reason: "not-found" | "invalid-transition"; current?: WorkspaceStatus };

/**
 * Cambia el estado de una bodega y lo **denormaliza** en `members/{uid}.workspaceStatus` de todos
 * sus miembros (D-1.4), para que las reglas de la Fase 2 decidan con una sola lectura.
 *
 * El documento de la bodega va en el primer batch junto con los primeros miembros. Con más de
 * ~450 miembros hay más de un batch y la propagación deja de ser atómica; para las bodegas de
 * este producto (decenas de personas) no ocurre, y si ocurriera, reintentar la misma acción es
 * idempotente.
 */
export async function changeWorkspaceStatus(
  db: Firestore,
  input: {
    workspaceId: string;
    action: WorkspaceStatusAction;
    actorUid: string;
    reason: string | null;
    now?: number;
  },
): Promise<WorkspaceStatusChangeResult> {
  const workspaceRef = db.collection("workspaces").doc(input.workspaceId);
  const snapshot = await workspaceRef.get();
  if (!snapshot.exists) return { ok: false, reason: "not-found" };

  const rawStatus = snapshot.data()?.status;
  const current = (WORKSPACE_STATUSES as readonly unknown[]).includes(rawStatus)
    ? (rawStatus as WorkspaceStatus)
    : "pending";
  const next = nextWorkspaceStatus(current, input.action);
  if (!next) return { ok: false, reason: "invalid-transition", current };

  const now = input.now ?? Date.now();
  const update: Record<string, unknown> = { status: next, statusChangedAt: now };
  if (input.action === "approve") {
    update.approvedAt = now;
    update.approvedBy = input.actorUid;
  }
  if (input.action === "suspend") {
    update.suspendedAt = now;
    update.suspendedBy = input.actorUid;
    update.suspendedReason = input.reason;
  }
  if (input.action === "reactivate") {
    update.suspendedAt = null;
    update.suspendedBy = null;
    update.suspendedReason = null;
    if (snapshot.data()?.approvedAt == null) {
      update.approvedAt = now;
      update.approvedBy = input.actorUid;
    }
  }

  const members = await workspaceRef.collection("members").get();
  const memberRefs = members.docs.map((member) => member.ref);

  let batch = db.batch();
  batch.update(workspaceRef, update);
  let pending = 1;
  for (const memberRef of memberRefs) {
    if (pending >= BATCH_LIMIT) {
      await batch.commit();
      batch = db.batch();
      pending = 0;
    }
    batch.update(memberRef, { workspaceStatus: next });
    pending += 1;
  }
  await batch.commit();

  return { ok: true, status: next, membersUpdated: memberRefs.length };
}
