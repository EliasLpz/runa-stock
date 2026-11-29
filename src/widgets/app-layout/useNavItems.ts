"use client";

import { isPending, useBranchRequests } from "@/entities/branch-request";
import { useFeatureFlags } from "@/entities/feature-flags";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { canSeeModule } from "@/entities/team";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { branchLabels, useWorkspace } from "@/entities/workspace";
import { NAV_ITEMS } from "./nav-items";

/** Navegación visible: módulos permitidos en la ubicación activa y con su bandera encendida, más
 * `/admin` al super admin. "Puntos" lleva el nombre que les dé la bodega (D-13.4) y, en la
 * principal, "Solicitudes" cuenta las pendientes (Fase 11). */
export function useNavItems() {
  const uid = useCurrentUserId();
  const { profile } = useUserProfile(uid);
  const { locationId, role } = useActiveLocation();
  const { flags } = useFeatureFlags();
  const workspaceId = useCurrentWorkspaceId();
  const { workspace } = useWorkspace(workspaceId);
  const admin = isPlatformAdmin(profile);
  const branchesLabel = branchLabels(workspace?.settings).plural;
  const inbox =
    flags.enableBranchRequests &&
    locationId === MAIN_LOCATION_ID &&
    canSeeModule("requests", locationId, role);
  const { requests } = useBranchRequests(inbox ? workspaceId : null, null);
  const pending = requests.filter(isPending).length;
  return NAV_ITEMS.filter((item) => {
    if (item.platformAdminOnly) return admin;
    if (item.flag && !flags[item.flag]) return false;
    if (item.branchOnly && locationId === MAIN_LOCATION_ID) return false;
    if (item.mainOnly && locationId !== MAIN_LOCATION_ID) return false;
    if (!item.module) return true;
    return locationId !== null && canSeeModule(item.module, locationId, role);
  }).map((item) => {
    if (item.key === "puntos") return { ...item, label: branchesLabel };
    if (item.key === "solicitudes" && pending > 0) return { ...item, badge: pending };
    return item;
  });
}
