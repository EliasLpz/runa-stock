"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSessionStore } from "@/entities/session";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";

/**
 * En `/login`: quien ya tiene sesión salta directo a su bodega en vez de ver el formulario. En el
 * login de un dominio propio (`target`), a la bodega de ese dominio **sólo si es suya o es miembro**
 * (hotfix 1.0.1); si no (super admin incluido), a su propia bodega.
 */
export function LoginSessionGate({
  children,
  target = null,
}: {
  children: React.ReactNode;
  target?: { workspaceId: string; slug: string } | null;
}) {
  const router = useRouter();
  const status = useSessionStore((state) => state.status);
  const homeSlug = useSessionStore((state) => state.homeSlug);
  const account = useSessionStore((state) => state.account);
  const workspaceIds = useSessionStore((state) => state.workspaceIds);
  const targetIsMine = target !== null && workspaceIds.includes(target.workspaceId);
  const targetSlug = target?.slug ?? null;

  useEffect(() => {
    const slug = targetIsMine ? targetSlug : homeSlug;
    if (status === "authenticated" && account === "ready" && slug) {
      router.replace(`/${slug}/inicio`);
    }
  }, [status, account, homeSlug, targetSlug, targetIsMine, router]);

  if (status === "loading") return <FullScreenLoader />;
  if (status === "authenticated" && account !== "error") {
    return <FullScreenLoader label="Entrando…" />;
  }
  return children;
}
