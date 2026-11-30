"use client";

import { isPending, useBranchRequests } from "@/entities/branch-request";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { canSeeModule } from "@/entities/team";
import { useNewTicketCount } from "@/entities/ticket";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { branchLabels, useWorkspace, useWorkspaceFeatureFlags } from "@/entities/workspace";
import { NAV_ITEMS } from "./nav-items";
import { useSettingsTabs } from "./SettingsTabs";

/** Navegación visible: módulos permitidos en la ubicación activa y con su bandera encendida, más
 * `/admin` al super admin. "Puntos" lleva el nombre que les dé la bodega (D-13.4) y, en la
 * principal, "Solicitudes" cuenta las pendientes (Fase 11) y "Tickets" los nuevos (Ajustes 9). */
export function useNavItems() {
  const uid = useCurrentUserId();
  const { profile } = useUserProfile(uid);
  const { locationId, role } = useActiveLocation();
  const workspaceId = useCurrentWorkspaceId();
  const { workspace } = useWorkspace(workspaceId);
  const { flags } = useWorkspaceFeatureFlags(workspaceId);
  const admin = isPlatformAdmin(profile);
  const branchesLabel = branchLabels(workspace?.settings).plural;
  const inbox =
    flags.enableBranchRequests &&
    locationId === MAIN_LOCATION_ID &&
    canSeeModule("requests", locationId, role);
  const { requests } = useBranchRequests(inbox ? workspaceId : null, null);
  const pending = requests.filter(isPending).length;
  // Tickets en "Nuevo" (Ajustes 9): que un pedido de la tienda no se quede esperando sin que nadie
  // lo vea. La principal cuenta los de todos los lugares, como su tablero.
  const watchTickets =
    flags.enableStorefronts && locationId !== null && canSeeModule("tickets", locationId, role);
  const newTickets = useNewTicketCount(
    watchTickets ? workspaceId : null,
    locationId === MAIN_LOCATION_ID ? null : locationId,
  );
  const settingsTabs = useSettingsTabs();
  return NAV_ITEMS.filter((item) => {
    if (item.platformAdminOnly) return admin;
    // Ajustes se ve si hay alguna pestaña (ventas: sólo la tienda).
    if (item.key === "ajustes") return settingsTabs.length > 0;
    if (item.flag && !flags[item.flag]) return false;
    if (item.branchOnly && locationId === MAIN_LOCATION_ID) return false;
    if (item.mainOnly && locationId !== MAIN_LOCATION_ID) return false;
    if (!item.module) return true;
    return locationId !== null && canSeeModule(item.module, locationId, role);
  }).map((item) => {
    if (item.key === "puntos") return { ...item, label: branchesLabel };
    if (item.key === "solicitudes" && pending > 0) return { ...item, badge: pending };
    if (item.key === "tickets" && newTickets > 0) return { ...item, badge: newTickets };
    return item;
  });
}
