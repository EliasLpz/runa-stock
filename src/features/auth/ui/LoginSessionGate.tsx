"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSessionStore } from "@/entities/session";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";

/** En `/login`: quien ya tiene sesión salta directo a su bodega en vez de ver el formulario. */
export function LoginSessionGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const status = useSessionStore((state) => state.status);
  const homeSlug = useSessionStore((state) => state.homeSlug);
  const account = useSessionStore((state) => state.account);

  useEffect(() => {
    if (status === "authenticated" && account === "ready" && homeSlug) {
      router.replace(`/${homeSlug}/inicio`);
    }
  }, [status, account, homeSlug, router]);

  if (status === "loading") return <FullScreenLoader />;
  if (status === "authenticated" && account !== "error") {
    return <FullScreenLoader label="Entrando…" />;
  }
  return children;
}
