import type { EnsuredAccount } from "../api/ensure-account";

/**
 * ¿Esta cuenta trabaja en la bodega del dominio (D-14.3)? Dueño, miembro activo o super admin.
 * Es experiencia, no seguridad: si alguien se lo salta, las reglas igual le cierran todo.
 */
export function belongsToWorkspace(
  account: Pick<EnsuredAccount, "isPlatformAdmin" | "memberships">,
  uid: string,
  workspaceId: string,
): boolean {
  return (
    account.isPlatformAdmin ||
    uid === workspaceId ||
    account.memberships.some((membership) => membership.workspaceId === workspaceId)
  );
}
