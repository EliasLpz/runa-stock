import type { EnsuredAccount } from "../api/ensure-account";

/**
 * ¿Esta cuenta trabaja en la bodega del dominio (D-14.3)? Sólo el dueño o un miembro.
 *
 * El super admin **no** cuenta (FIX hotfix 1.0.1): puede revisar cualquier bodega, pero sólo si la
 * elige él desde Administración. Entrar por el login de una tienda ajena no debe meterlo a esa
 * bodega ni dejarla como su bodega de inicio. Es experiencia, no seguridad: las reglas y las rutas
 * `/api` igual le cierran todo a quien no es de la bodega.
 */
export function belongsToWorkspace(
  account: Pick<EnsuredAccount, "memberships">,
  uid: string,
  workspaceId: string,
): boolean {
  return (
    uid === workspaceId ||
    account.memberships.some((membership) => membership.workspaceId === workspaceId)
  );
}

/** Bodegas donde la cuenta trabaja por derecho propio: la suya (si la tiene) y las que la invitaron. */
export function ownWorkspaceIds(
  account: Pick<EnsuredAccount, "memberships" | "hasOwnWorkspace">,
  uid: string,
): string[] {
  const ids = account.memberships.map((membership) => membership.workspaceId);
  return account.hasOwnWorkspace ? [uid, ...ids] : ids;
}
