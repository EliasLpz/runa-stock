"use client";

import { isPending, useBranchRequests } from "@/entities/branch-request";
import { MAIN_LOCATION_ID } from "@/entities/location";
import { useModuleAccess } from "@/entities/module-access";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { useNewTicketCount } from "@/entities/ticket";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { branchLabels, useWorkspace } from "@/entities/workspace";
import { NAV_ITEMS, type NavItem } from "./nav-items";
import { useSettingsTabs } from "./SettingsTabs";

/** Navegación visible: módulos abiertos en la ubicación activa (bandera, cuenta y rol, con la misma
 * función que `ModuleGuard`, Fase 19), más `/admin` al super admin. "Puntos" lleva el nombre que les
 * dé la bodega (D-13.4), "Cobranza" se llama "Mi saldo" en un punto y, en la principal, "Surtido de
 * puntos" cuenta las pendientes (Fase 11) y "Pedidos en línea" los nuevos (Ajustes 9).
 *
 * Mientras llegan el perfil y las banderas sólo se pinta `/admin`: los defaults son "todo
 * encendido" y un módulo apagado asomaría en un parpadeo. */
export function useNavState(): { items: NavItem[]; isLoading: boolean } {
  const uid = useCurrentUserId();
  const { profile } = useUserProfile(uid);
  const workspaceId = useCurrentWorkspaceId();
  const { workspace } = useWorkspace(workspaceId);
  const access = useModuleAccess();
  const { locationId } = access;
  const admin = isPlatformAdmin(profile);
  const branchesLabel = branchLabels(workspace?.settings).plural;
  const ready = !access.isLoading;
  const inbox = ready && locationId === MAIN_LOCATION_ID && access.isOpen("requests");
  const { requests } = useBranchRequests(inbox ? workspaceId : null, null);
  const pending = requests.filter(isPending).length;
  // Tickets en "Nuevo" (Ajustes 9): que un pedido de la tienda no se quede esperando sin que nadie
  // lo vea. Cada ubicación cuenta sólo los suyos, la principal también (1-dic-2026).
  const watchTickets = ready && locationId !== null && access.isOpen("tickets");
  const newTickets = useNewTicketCount(watchTickets ? workspaceId : null, locationId);
  const settingsTabs = useSettingsTabs();
  const items = NAV_ITEMS.filter((item) => {
    if (item.platformAdminOnly) return admin;
    if (!ready) return false;
    // Ajustes se ve si hay alguna pestaña (ventas: sólo la tienda).
    if (item.key === "ajustes") return settingsTabs.length > 0;
    if (item.branchOnly && locationId === MAIN_LOCATION_ID) return false;
    if (item.mainOnly && locationId !== MAIN_LOCATION_ID) return false;
    if (!item.module) return true;
    // Existencias en la principal: la abre su módulo o el de toda la bodega (D-28.5).
    if (item.altModule && locationId === MAIN_LOCATION_ID && access.isOpen(item.altModule)) {
      return true;
    }
    return access.isOpen(item.module);
  }).map((item) => {
    if (item.key === "puntos") return { ...item, label: branchesLabel };
    // En un punto, la cuenta corriente es lo que él debe a la bodega (D-28.2).
    if (item.key === "cuentas" && locationId !== MAIN_LOCATION_ID) {
      return { ...item, label: "Mi saldo" };
    }
    if (item.key === "solicitudes" && locationId !== MAIN_LOCATION_ID) {
      return { ...item, label: "Pedir surtido" };
    }
    if (item.key === "solicitudes" && pending > 0) return { ...item, badge: pending };
    if (item.key === "tickets" && newTickets > 0) return { ...item, badge: newTickets };
    return item;
  });
  return { items, isLoading: !ready };
}

export function useNavItems(): NavItem[] {
  return useNavState().items;
}
