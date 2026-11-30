import type { User } from "firebase/auth";
import { create } from "zustand";

export type SessionStatus = "loading" | "authenticated" | "unauthenticated";

/**
 * `account`: estado del alta de la cuenta (perfil + username + bodega propia) que corre en cada
 * inicio de sesión (`ensureAccount`). Las pantallas privadas esperan a `ready` para no suscribirse
 * a un `users/{uid}` que todavía no existe.
 */
export type AccountStatus = "idle" | "preparing" | "ready" | "error";

type SessionState = {
  user: User | null;
  status: SessionStatus;
  account: AccountStatus;
  /** Username de la cuenta (= slug de su bodega propia, si la tiene). `null` hasta el alta. */
  username: string | null;
  /** Slug donde aterriza la sesión (`resolveHomeSlug`). */
  homeSlug: string | null;
  /** Lo invitaron a una bodega pero falta verificar su correo para que la invitación aplique. */
  inviteNeedsVerification: boolean;
  /**
   * Bodegas donde trabaja por derecho propio: la suya y las que lo invitaron. El super admin puede
   * abrir otras, pero sólo éstas cuentan como "su" bodega (login de una tienda, último inicio).
   */
  workspaceIds: string[];
  setUser: (user: User | null) => void;
  setAccount: (
    account: AccountStatus,
    identity?: {
      username: string;
      homeSlug: string;
      inviteNeedsVerification?: boolean;
      workspaceIds?: string[];
    } | null,
  ) => void;
};

export const useSessionStore = create<SessionState>((set) => ({
  user: null,
  status: "loading",
  account: "idle",
  username: null,
  homeSlug: null,
  inviteNeedsVerification: false,
  workspaceIds: [],
  setUser: (user) =>
    set(
      user
        ? {
            user,
            status: "authenticated",
            account: "preparing",
            username: null,
            homeSlug: null,
            inviteNeedsVerification: false,
            workspaceIds: [],
          }
        : {
            user: null,
            status: "unauthenticated",
            account: "idle",
            username: null,
            homeSlug: null,
            inviteNeedsVerification: false,
            workspaceIds: [],
          },
    ),
  setAccount: (account, identity) =>
    set(
      identity === undefined
        ? { account }
        : {
            account,
            username: identity?.username ?? null,
            homeSlug: identity?.homeSlug ?? null,
            inviteNeedsVerification: identity?.inviteNeedsVerification ?? false,
            workspaceIds: identity?.workspaceIds ?? [],
          },
    ),
}));
