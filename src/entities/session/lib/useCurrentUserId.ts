import { useSessionStore } from "../model/session-store";

/** Sólo dentro del árbol protegido por `AuthGuard`, que garantiza la sesión. */
export function useCurrentUserId(): string {
  const uid = useSessionStore((state) => state.user?.uid);
  if (!uid) {
    throw new Error("useCurrentUserId debe usarse dentro de un árbol protegido por AuthGuard.");
  }
  return uid;
}
