import type { EnsuredAccount } from "../api/ensure-account";

/**
 * Bodega donde aterriza la sesión: la última visitada; si no, la propia; si no tiene (o la suya
 * sigue en revisión y lo invitaron a otra), la primera a la que pertenece. Si no tiene ninguna,
 * su username: verá "Esta bodega no existe" (invitación caducada) o, si su invitación espera que
 * verifique el correo, la pantalla para hacerlo.
 */
export function resolveHomeSlug(account: EnsuredAccount, lastSlug: string | null): string {
  const invitedTo = account.memberships[0]?.workspaceUsername ?? null;
  // Con la bodega propia en revisión y una invitación aceptada, se entra a la que lo invitó.
  const ownUsable = account.hasOwnWorkspace && !(account.ownWorkspacePending && invitedTo);
  if (lastSlug && (lastSlug !== account.username || ownUsable)) return lastSlug;
  if (ownUsable) return account.username;
  return invitedTo ?? account.username;
}
