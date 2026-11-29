"use client";

import { useCurrentUserId } from "@/entities/session";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { NAV_ITEMS } from "./nav-items";

export function useNavItems() {
  const uid = useCurrentUserId();
  const { profile } = useUserProfile(uid);
  const admin = isPlatformAdmin(profile);
  return NAV_ITEMS.filter((item) => !item.platformAdminOnly || admin);
}
