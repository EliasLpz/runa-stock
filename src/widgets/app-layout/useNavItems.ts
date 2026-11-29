"use client";

import { useFeatureFlags } from "@/entities/feature-flags";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { useCurrentUserId } from "@/entities/session";
import { canSeeModule } from "@/entities/team";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { NAV_ITEMS } from "./nav-items";

/** Navegación visible: módulos permitidos en la ubicación activa y con su bandera encendida, más
 * `/admin` al super admin. */
export function useNavItems() {
  const uid = useCurrentUserId();
  const { profile } = useUserProfile(uid);
  const { locationId, role } = useActiveLocation();
  const { flags } = useFeatureFlags();
  const admin = isPlatformAdmin(profile);
  return NAV_ITEMS.filter((item) => {
    if (item.platformAdminOnly) return admin;
    if (item.flag && !flags[item.flag]) return false;
    if (item.branchOnly && locationId === MAIN_LOCATION_ID) return false;
    if (!item.module) return true;
    return locationId !== null && canSeeModule(item.module, locationId, role);
  });
}
