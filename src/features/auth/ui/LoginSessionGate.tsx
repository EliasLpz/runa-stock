"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSessionStore } from "@/entities/session";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";

/** En `/login`: quien ya tiene sesión salta directo a su bodega en vez de ver el formulario. En el
 * login de un dominio propio (`targetSlug`), a la bodega de ese dominio. */
export function LoginSessionGate({
  children,
  targetSlug = null,
}: {
  children: React.ReactNode;
  targetSlug?: string | null;
}) {
  const router = useRouter();
  const status = useSessionStore((state) => state.status);
  const homeSlug = useSessionStore((state) => state.homeSlug);
  const account = useSessionStore((state) => state.account);

  useEffect(() => {
    const slug = targetSlug ?? homeSlug;
    if (status === "authenticated" && account === "ready" && slug) {
      router.replace(`/${slug}/inicio`);
    }
  }, [status, account, homeSlug, targetSlug, router]);

  if (status === "loading") return <FullScreenLoader />;
  if (status === "authenticated" && account !== "error") {
    return <FullScreenLoader label="Entrando…" />;
  }
  return children;
}
