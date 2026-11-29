"use client";

import { LogoutButton } from "@/features/auth";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { useWorkspace } from "@/entities/workspace";
import { Badge } from "@/shared/ui/badge";
import { BrandMark } from "@/shared/ui/brand-mark";

/**
 * Rol con el que se está viendo la bodega. Fase 1: dueño o super admin; desde la Fase 2 el rol de
 * la ubicación (`members/{uid}.access`).
 */
function useRoleLabel(): string | null {
  const uid = useCurrentUserId();
  const workspaceId = useCurrentWorkspaceId();
  const { profile } = useUserProfile(uid);
  if (uid === workspaceId) return "Dueño";
  if (isPlatformAdmin(profile)) return "Super admin";
  return null;
}

export function Topbar() {
  const uid = useCurrentUserId();
  const workspaceId = useCurrentWorkspaceId();
  const { profile } = useUserProfile(uid);
  const { workspace } = useWorkspace(workspaceId);
  const roleLabel = useRoleLabel();

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur md:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <BrandMark className="md:hidden" />
        <span className="truncate text-sm font-semibold text-foreground">
          {workspace?.name ?? "Bodega"}
        </span>
        {roleLabel && (
          <Badge variant="outline" className="shrink-0">
            {roleLabel}
          </Badge>
        )}
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <span className="hidden truncate text-xs text-muted-foreground sm:inline">
          {profile?.email ?? profile?.username}
        </span>
        <div className="md:hidden">
          <LogoutButton collapsed />
        </div>
      </div>
    </header>
  );
}
