"use client";

import { PushBell } from "@/features/push-notifications";
import { LOCATION_ROLE_LABELS, useActiveLocation } from "@/entities/location";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { useWorkspace } from "@/entities/workspace";
import { Badge } from "@/shared/ui/badge";
import { BrandMark } from "@/shared/ui/brand-mark";
import { ScreenHelp } from "@/widgets/guide";
import { AccountMenu } from "./AccountMenu";
import { CommandSearch } from "./CommandSearch";
import { LocationSwitcher } from "./LocationSwitcher";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

/** Rol con el que se ve la ubicación activa: dueño, super admin o el rol de `members.access`. */
function useRoleLabel(): string | null {
  const uid = useCurrentUserId();
  const workspaceId = useCurrentWorkspaceId();
  const { profile } = useUserProfile(uid);
  const { role } = useActiveLocation();
  if (uid === workspaceId) return "Dueño";
  if (role && !isPlatformAdmin(profile)) return LOCATION_ROLE_LABELS[role];
  if (isPlatformAdmin(profile)) return "Super admin";
  return null;
}

export function Topbar() {
  const workspaceId = useCurrentWorkspaceId();
  const { workspace } = useWorkspace(workspaceId);
  const roleLabel = useRoleLabel();

  return (
    <header className="sticky top-0 z-30 box-content flex h-14 items-center justify-between gap-2 border-b border-border bg-background/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur md:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <BrandMark className="md:hidden" />
        <WorkspaceSwitcher currentName={workspace?.name ?? "Bodega"} />
        {roleLabel && (
          <Badge variant="outline" className="hidden shrink-0 sm:inline-flex">
            {roleLabel}
          </Badge>
        )}
      </div>
      {/* Buscar · Ayuda · Campana · Ubicación · Cuenta (D-28.8). La ubicación siempre a la vista:
          contesta "¿dónde estoy?". */}
      <div className="flex min-w-0 items-center gap-1">
        <CommandSearch />
        <ScreenHelp variant="icon" />
        <PushBell />
        <LocationSwitcher />
        <AccountMenu roleLabel={roleLabel} />
      </div>
    </header>
  );
}
