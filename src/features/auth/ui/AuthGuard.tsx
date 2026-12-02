"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSessionStore } from "@/entities/session";
import { Button } from "@/shared/ui/button";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";

/**
 * Protege un árbol privado: sin sesión manda a `/login`; con sesión espera a que el alta de la
 * cuenta (`ensureAccount`) termine antes de montar nada que lea `users/{uid}` o la bodega.
 *
 * Es experiencia, no seguridad: lo que de verdad impide leer datos ajenos son `firestore.rules`
 * y `authorizeRequest` en las rutas `/api`.
 */
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const status = useSessionStore((state) => state.status);
  const account = useSessionStore((state) => state.account);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  if (account === "error") {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-background p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
        <p className="max-w-sm text-sm text-muted-foreground">
          No pudimos preparar tu cuenta. Revisa tu conexión e inténtalo de nuevo.
        </p>
        <Button onClick={() => window.location.reload()}>Reintentar</Button>
      </div>
    );
  }

  if (status !== "authenticated" || account !== "ready") {
    return <FullScreenLoader label="Preparando tu cuenta…" />;
  }

  return children;
}
