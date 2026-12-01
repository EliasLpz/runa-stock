import "server-only";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { paymentRefs, writeDisconnect } from "@/entities/payment/server";
import {
  BRANCH_STATUSES,
  nextBranchStatus,
  type BranchStatus,
  type BranchStatusAction,
} from "./model/schema";

/** Punto de entrada **sólo de servidor** (FIX-2018). */
export { BRANCH_STATUS_ACTIONS } from "./model/schema";
export type { BranchStatusAction } from "./model/schema";

export type BranchStatusChangeResult =
  | { ok: true; status: BranchStatus; membersUpdated: number }
  | { ok: false; reason: "not-found" | "invalid-transition"; current?: BranchStatus };

/**
 * Suspende, archiva o reactiva un punto y copia el corte a `members.suspendedLocations` de quien
 * tenga acceso ahí (D-2.6): la persona conserva sus otras ubicaciones.
 */
export async function changeBranchStatus(
  db: Firestore,
  input: { workspaceId: string; branchId: string; action: BranchStatusAction; now?: number },
): Promise<BranchStatusChangeResult> {
  const workspaceRef = db.collection("workspaces").doc(input.workspaceId);
  const branchRef = workspaceRef.collection("branches").doc(input.branchId);
  const snapshot = await branchRef.get();
  if (!snapshot.exists) return { ok: false, reason: "not-found" };

  const raw = snapshot.data()?.status;
  const current = (BRANCH_STATUSES as readonly unknown[]).includes(raw)
    ? (raw as BranchStatus)
    : "active";
  const next = nextBranchStatus(current, input.action);
  if (!next) return { ok: false, reason: "invalid-transition", current };

  const now = input.now ?? Date.now();
  const members = await workspaceRef
    .collection("members")
    .where("locationIds", "array-contains", input.branchId)
    .get();
  // D-P14: archivar un punto corta su cuenta de cobro en línea en el mismo lote.
  const account =
    next === "archived"
      ? (await paymentRefs(db, input.workspaceId, input.branchId).account.get()).data()
      : undefined;

  const batch = db.batch();
  batch.update(branchRef, {
    status: next,
    statusChangedAt: now,
    archivedAt: next === "archived" ? now : null,
  });
  if (account && account.status !== "disconnected") {
    writeDisconnect(batch, db, {
      workspaceId: input.workspaceId,
      locationId: input.branchId,
      reason: "branch_archived",
      now,
    });
  }
  const cut = next !== "active";
  for (const member of members.docs) {
    batch.update(member.ref, {
      suspendedLocations: cut
        ? FieldValue.arrayUnion(input.branchId)
        : FieldValue.arrayRemove(input.branchId),
    });
  }
  await batch.commit();
  return { ok: true, status: next, membersUpdated: members.size };
}
