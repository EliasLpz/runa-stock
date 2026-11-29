import type { User } from "firebase/auth";
import { getFeatureFlags } from "@/entities/feature-flags";
import {
  createUserProfileIfMissing,
  getStoredUsername,
  getUserProfileOnce,
  type Membership,
} from "@/entities/user";
import { buildUsernameCandidates, reserveUsername } from "@/entities/username";
import { ensureWorkspace, workspaceExists } from "@/entities/workspace";
import { authedFetch } from "@/shared/api/authed-fetch";
import { logger } from "@/shared/lib/logger";

export type EnsuredAccount = {
  username: string;
  isPlatformAdmin: boolean;
  /** Bodegas ajenas a las que pertenece (incluye las que acaba de aceptar). */
  memberships: Membership[];
  /** Tiene bodega propia (la creó ahora o ya existía). */
  hasOwnWorkspace: boolean;
};

/**
 * Alta idempotente de la cuenta, en cada inicio de sesión y en este orden (lo exigen las reglas):
 *
 * 1. `usernames/{slug}`: se reserva un slug único (transacción) si la cuenta no tiene perfil.
 * 2. `users/{uid}`: perfil sin roles y `active`.
 * 3. `POST /api/workspace/accept-invite`: si alguien invitó a este correo (y está verificado),
 *    queda como miembro de esa bodega.
 * 4. `workspaces/{uid}`: bodega propia, `pending` mientras `requireWorkspaceApproval` siga
 *    encendido (D-9). **Sólo si no pertenece a ninguna bodega**: quien llega invitado no necesita
 *    una bodega propia en revisión (§4.1 del plan). Una cuenta suspendida no la crea.
 * 5. `POST /api/account/bootstrap`: el servidor decide si esta cuenta es el super admin
 *    (`INITIAL_ADMIN_EMAIL` + correo verificado) y, si lo es, le pone el rol y activa su bodega.
 *    El cliente nunca se pone roles a sí mismo.
 *
 * `SessionProvider` y `LoginForm` la llaman casi a la vez en el primer login: se deduplica por
 * `uid` para que no compitan por la misma reserva y el mismo `setDoc` (bug real de Runa Forge,
 * Fase 60.1).
 */
const inFlightByUid = new Map<string, Promise<EnsuredAccount>>();

/**
 * Bodega del dominio propio desde el que se entra (Fase 14). Con ella puesta, el alta no crea una
 * bodega propia en revisión: quien entra por `cdr.com/login` viene a trabajar en CDR, y si no es
 * de ahí se le cierra la sesión (D-14.3). Es estado de módulo y no un parámetro porque
 * `SessionProvider` y `LoginForm` comparten la misma llamada deduplicada.
 */
let loginScopeWorkspaceId: string | null = null;

export function setLoginScope(workspaceId: string | null): void {
  loginScopeWorkspaceId = workspaceId;
}

export function ensureAccount(user: User): Promise<EnsuredAccount> {
  const inFlight = inFlightByUid.get(user.uid);
  if (inFlight) return inFlight;

  const promise = ensureAccountUncached(user).finally(() => inFlightByUid.delete(user.uid));
  inFlightByUid.set(user.uid, promise);
  return promise;
}

async function ensureAccountUncached(user: User): Promise<EnsuredAccount> {
  const storedUsername = await getStoredUsername(user.uid);
  const username =
    storedUsername ??
    (await reserveUsername(
      buildUsernameCandidates({ email: user.email, displayName: user.displayName, uid: user.uid }),
      user.uid,
    ));

  const profile = await createUserProfileIfMissing(user, username);
  if (profile.status !== "active") {
    return {
      username: profile.username,
      isPlatformAdmin: false,
      memberships: [],
      hasOwnWorkspace: false,
    };
  }

  const accepted = await authedFetch<{ joined: unknown[] }>("/api/workspace/accept-invite", {
    method: "POST",
  }).catch((error: unknown) => {
    logger.fetchError("ensureAccount.acceptInvite", error, { path: `users/${user.uid}` });
    return { joined: [] };
  });
  const memberships =
    accepted.joined.length > 0
      ? ((await getUserProfileOnce(user.uid))?.memberships ?? profile.memberships)
      : profile.memberships;

  let hasOwnWorkspace = await workspaceExists(user.uid);
  if (!hasOwnWorkspace && memberships.length === 0 && loginScopeWorkspaceId === null) {
    const flags = await getFeatureFlags();
    await ensureWorkspace({
      uid: user.uid,
      username: profile.username,
      name: (user.displayName ?? profile.username).slice(0, 80),
      requireWorkspaceApproval: flags.requireWorkspaceApproval,
    });
    hasOwnWorkspace = true;
  }

  const isPlatformAdmin = await authedFetch<{ isPlatformAdmin: boolean }>(
    "/api/account/bootstrap",
    { method: "POST" },
  )
    .then((result) => result.isPlatformAdmin)
    .catch((error: unknown) => {
      // No bloquea el login: sin credenciales de Admin SDK (desarrollo local) la ruta da 503 y la
      // cuenta sigue siendo una cuenta normal.
      logger.fetchError("ensureAccount.bootstrap", error, { path: `users/${user.uid}` });
      return profile.roles.includes("admin");
    });

  return { username: profile.username, isPlatformAdmin, memberships, hasOwnWorkspace };
}

/**
 * Bodega donde aterriza la sesión: la última visitada; si no, la propia; si no tiene, la primera
 * a la que pertenece. Si no tiene ninguna, su username (verá "Esta bodega no existe" con la opción
 * de salir; pasa sólo si su invitación caducó).
 */
export function resolveHomeSlug(account: EnsuredAccount, lastSlug: string | null): string {
  if (lastSlug) return lastSlug;
  if (account.hasOwnWorkspace) return account.username;
  return account.memberships[0]?.workspaceUsername ?? account.username;
}
