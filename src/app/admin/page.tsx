"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSessionStore } from "@/entities/session";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { AdminConsole } from "@/widgets/admin";

/**
 * `/admin` de siempre: la consola vive ahora dentro del panel (`/{slug}/admin`), con el menú
 * lateral. Se manda a la bodega de inicio de la sesión (`resolveHomeSlug`: la última de las suyas o
 * la propia, nunca una ajena que haya revisado, hotfix 1.0.1); sin ninguna se queda aquí.
 */
export default function AdminPage() {
  const router = useRouter();
  const account = useSessionStore((state) => state.account);
  const target = useSessionStore((state) => state.homeSlug);

  useEffect(() => {
    if (target) router.replace(`/${target}/admin`);
  }, [router, target]);

  if (target || account === "preparing") {
    return <FullScreenLoader label="Abriendo la consola…" />;
  }
  return <AdminConsole />;
}
