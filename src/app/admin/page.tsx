"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { readLastWorkspaceSlug, useCurrentUserId, useSessionStore } from "@/entities/session";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { AdminConsole } from "@/widgets/admin";

/**
 * `/admin` de siempre: la consola vive ahora dentro del panel (`/{slug}/admin`), con el menú
 * lateral. Se manda a la última bodega abierta o a la propia; sólo si la cuenta no tiene ninguna se
 * queda aquí, en el armazón suelto.
 */
export default function AdminPage() {
  const router = useRouter();
  const uid = useCurrentUserId();
  const homeSlug = useSessionStore((state) => state.homeSlug);
  const target = (uid ? readLastWorkspaceSlug(uid) : null) ?? homeSlug;

  useEffect(() => {
    if (target) router.replace(`/${target}/admin`);
  }, [router, target]);

  if (target) return <FullScreenLoader label="Abriendo la consola…" />;
  return <AdminConsole />;
}
