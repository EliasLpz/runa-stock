import type { Firestore } from "firebase-admin/firestore";
import type { FeatureFlagKey } from "@/entities/feature-flags";
import { roleAtLocation, type WorkspaceActor } from "@/entities/member/server";
import { loadShareTargetLocation } from "@/entities/shared-doc/server";
import type { ShareLogTarget } from "@/entities/shared-doc/model/schema";
import type { AppModule } from "@/entities/team/model/permissions";

/** Módulo y bandera de cada documento: con el módulo apagado tampoco se comparte. */
export const SHARE_GUARD: Record<ShareLogTarget, { module: AppModule; flag: FeatureFlagKey }> = {
  sale: { module: "sales", flag: "enableSales" },
  quotation: { module: "quotations", flag: "enableQuotations" },
  ticket: { module: "tickets", flag: "enableStorefronts" },
};

/**
 * Quién manda o revoca: `roles` de la ubicación del documento (como cobrar o cancelar). La
 * principal no toca lo de los puntos; el dueño sí (es admin en todas).
 */
export function canShareAt(
  workspaceId: string,
  kind: ShareLogTarget,
  docId: string,
  roles: Array<"admin" | "ventas">,
) {
  return async (actor: WorkspaceActor, db: Firestore) => {
    const locationId = await loadShareTargetLocation(db, workspaceId, kind, docId);
    if (!locationId) return true; // que la operación responda 404
    const role = roleAtLocation(actor, locationId);
    return role !== null && (roles as string[]).includes(role);
  };
}
