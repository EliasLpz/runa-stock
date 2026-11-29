"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { readLastWorkspaceSlug, useSessionStore } from "@/entities/session";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";

/** En `/login`: quien ya tiene sesión salta directo a su bodega en vez de ver el formulario. */
export function LoginSessionGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const status = useSessionStore((state) => state.status);
  const uid = useSessionStore((state) => state.user?.uid ?? null);
  const username = useSessionStore((state) => state.username);
  const account = useSessionStore((state) => state.account);

  useEffect(() => {
    if (status === "authenticated" && account === "ready" && uid && username) {
      router.replace(`/${readLastWorkspaceSlug(uid) ?? username}/inicio`);
    }
  }, [status, account, uid, username, router]);

  if (status === "loading") return <FullScreenLoader />;
  if (status === "authenticated" && account !== "error") {
    return <FullScreenLoader label="Entrando…" />;
  }
  return children;
}
