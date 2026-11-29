"use client";

import { useFeatureFlags } from "@/entities/feature-flags";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { canSeeModule } from "@/entities/team";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { branchLabels, useWorkspace } from "@/entities/workspace";
import { NAV_ITEMS } from "./nav-items";

/** Navegación visible: módulos permitidos en la ubicación activa y con su bandera encendida, más
 * `/admin` al super admin. "Puntos" lleva el nombre que les dé la bodega (D-13.4). */
export function useNavItems() {
  const uid = useCurrentUserId();
  const { profile } = useUserProfile(uid);
  const { locationId, role } = useActiveLocation();
  const { flags } = useFeatureFlags();
  const { workspace } = useWorkspace(useCurrentWorkspaceId());
  const admin = isPlatformAdmin(profile);
  const branchesLabel = branchLabels(workspace?.settings).plural;
  return NAV_ITEMS.filter((item) => {
    if (item.platformAdminOnly) return admin;
    if (item.flag && !flags[item.flag]) return false;
    if (item.branchOnly && locationId === MAIN_LOCATION_ID) return false;
    if (item.mainOnly && locationId !== MAIN_LOCATION_ID) return false;
    if (!item.module) return true;
    return locationId !== null && canSeeModule(item.module, locationId, role);
  }).map((item) => (item.key === "puntos" ? { ...item, label: branchesLabel } : item));
}
