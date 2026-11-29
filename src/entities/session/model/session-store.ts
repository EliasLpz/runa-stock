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
  /** Username de la cuenta (= slug de su bodega propia). `null` hasta que el alta termina. */
  username: string | null;
  setUser: (user: User | null) => void;
  setAccount: (account: AccountStatus, username?: string | null) => void;
};

export const useSessionStore = create<SessionState>((set) => ({
  user: null,
  status: "loading",
  account: "idle",
  username: null,
  setUser: (user) =>
    set(
      user
        ? { user, status: "authenticated", account: "preparing", username: null }
        : { user: null, status: "unauthenticated", account: "idle", username: null },
    ),
  setAccount: (account, username) =>
    set((state) => ({ account, username: username === undefined ? state.username : username })),
}));
