"use client";

import type { UserProfile } from "@/entities/user";
import { Button } from "@/shared/ui/button";
import { changeUserStatus } from "../api/admin-status";
import { StatusActionDialog } from "./StatusActionDialog";

/** Suspender o reactivar una cuenta. No se ofrece sobre uno mismo ni sobre un super admin. */
export function UserStatusAction({
  profile,
  currentUid,
}: {
  profile: UserProfile;
  currentUid: string;
}) {
  if (profile.uid === currentUid || profile.roles.includes("admin")) return null;

  const isSuspended = profile.status === "suspended";
  return (
    <StatusActionDialog
      trigger={
        <Button size="sm" variant={isSuspended ? "outline" : "destructive"}>
          {isSuspended ? "Reactivar" : "Suspender"}
        </Button>
      }
      title={
        isSuspended ? `¿Reactivar a ${profile.username}?` : `¿Suspender a ${profile.username}?`
      }
      description={
        isSuspended
          ? "Recupera el acceso de inmediato."
          : "Pierde el acceso a todo de inmediato, en cualquier bodega. No se borra nada."
      }
      confirmLabel={isSuspended ? "Reactivar" : "Suspender"}
      destructive={!isSuspended}
      requireReason={!isSuspended}
      successMessage={isSuspended ? "Cuenta reactivada" : "Cuenta suspendida"}
      onConfirm={(reason) =>
        changeUserStatus(profile.uid, isSuspended ? "reactivate" : "suspend", reason)
      }
    />
  );
}
