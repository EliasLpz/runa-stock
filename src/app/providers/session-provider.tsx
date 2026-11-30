"use client";

import { onAuthStateChanged } from "firebase/auth";
import { useEffect } from "react";
import { ensureAccount, ownWorkspaceIds, resolveHomeSlug } from "@/features/auth";
import { readLastWorkspaceSlug, useSessionStore } from "@/entities/session";
import { auth } from "@/shared/api/firebase";
import { setClientErrorUser } from "@/shared/lib/client-error-sink";
import { logger } from "@/shared/lib/logger";

/**
 * Escucha la sesión de Firebase Auth y, en cada inicio de sesión, corre el alta idempotente de la
 * cuenta (`ensureAccount`). Un token de invalidación evita que un `ensureAccount` lento de una
 * sesión anterior marque como lista la cuenta de la sesión nueva.
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const setUser = useSessionStore((state) => state.setUser);
  const setAccount = useSessionStore((state) => state.setAccount);

  useEffect(() => {
    let currentToken = 0;

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      const token = ++currentToken;
      setUser(user);
      setClientErrorUser(user?.uid ?? null);
      if (!user) return;

      ensureAccount(user)
        .then((account) => {
          if (token !== currentToken) return;
          setAccount("ready", {
            username: account.username,
            homeSlug: resolveHomeSlug(account, readLastWorkspaceSlug(user.uid)),
            inviteNeedsVerification: account.inviteNeedsVerification,
            workspaceIds: ownWorkspaceIds(account, user.uid),
          });
        })
        .catch((error: unknown) => {
          logger.firestoreError("SessionProvider.ensureAccount", error, {
            path: `users/${user.uid}`,
          });
          if (token === currentToken) setAccount("error");
        });
    });

    return () => {
      currentToken += 1;
      unsubscribe();
    };
  }, [setUser, setAccount]);

  return children;
}
