"use client";

import { useEffect, useState } from "react";
import { isFirebaseError, logger } from "@/shared/lib/logger";
import { subscribeUserProfile } from "../api/user-profile";
import type { UserProfile } from "../model/schema";

const MAX_PERMISSION_DENIED_RETRIES = 3;
const RETRY_DELAY_MS = 800;

type State = { uid: string; profile: UserProfile | null; isLoading: boolean; error: Error | null };

/**
 * Perfil propio en vivo. Reintenta `permission-denied` en el arranque (carrera conocida de Runa
 * Forge: el primer snapshot puede salir antes de que el token recién emitido llegue al canal del
 * SDK, y el SDK no reintenta ese error solo).
 */
export function useUserProfile(uid: string | null) {
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    if (!uid) return;
    let unsubscribe: (() => void) | undefined;
    let retryTimeout: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    let attempt = 0;

    function subscribe(currentUid: string) {
      unsubscribe = subscribeUserProfile(
        currentUid,
        (profile) => setState({ uid: currentUid, profile, isLoading: false, error: null }),
        (error) => {
          if (
            isFirebaseError(error) &&
            error.code === "permission-denied" &&
            attempt < MAX_PERMISSION_DENIED_RETRIES
          ) {
            attempt += 1;
            retryTimeout = setTimeout(() => {
              if (!cancelled) subscribe(currentUid);
            }, RETRY_DELAY_MS * attempt);
            return;
          }
          logger.firestoreError("useUserProfile", error, { path: `users/${currentUid}` });
          setState({ uid: currentUid, profile: null, isLoading: false, error });
        },
      );
    }

    subscribe(uid);
    return () => {
      cancelled = true;
      if (retryTimeout) clearTimeout(retryTimeout);
      unsubscribe?.();
    };
  }, [uid]);

  // El estado guarda de QUÉ cuenta es: al cambiar de sesión no se devuelve el perfil anterior.
  if (!uid || state?.uid !== uid) return { profile: null, isLoading: Boolean(uid), error: null };
  return { profile: state.profile, isLoading: state.isLoading, error: state.error };
}
