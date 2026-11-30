"use client";

import { Loader2, LogOut, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useSessionStore } from "@/entities/session";
import { logger } from "@/shared/lib/logger";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { signOutUser } from "../api/auth";

export type LoginTarget = { workspaceId: string; slug: string; name: string };

/**
 * Quien ya tiene sesión no vuelve a ver el formulario:
 *
 * - En `/login`, salta a su bodega de inicio.
 * - En el login de una bodega (`/{slug}/acceso`, `target`), entra a esa bodega **sólo si es suya o
 *   es miembro** (hotfix 1.0.1). Si no (super admin incluido), se queda en el login de esa bodega:
 *   avisa con qué cuenta está y ofrece cambiar de cuenta o ir a la suya, sin llevarlo a ningún lado
 *   por su cuenta (1.0.2).
 */
export function LoginSessionGate({
  children,
  target = null,
}: {
  children: React.ReactNode;
  target?: LoginTarget | null;
}) {
  const router = useRouter();
  const status = useSessionStore((state) => state.status);
  const homeSlug = useSessionStore((state) => state.homeSlug);
  const account = useSessionStore((state) => state.account);
  const email = useSessionStore((state) => state.user?.email ?? null);
  const workspaceIds = useSessionStore((state) => state.workspaceIds);
  const targetIsMine = target !== null && workspaceIds.includes(target.workspaceId);
  const targetSlug = target?.slug ?? null;
  const destination = target ? (targetIsMine ? targetSlug : null) : homeSlug;

  useEffect(() => {
    if (status === "authenticated" && account === "ready" && destination) {
      router.replace(`/${destination}/inicio`);
    }
  }, [status, account, destination, router]);

  if (status === "loading") return <FullScreenLoader />;
  if (status === "authenticated" && account === "ready" && target && !targetIsMine) {
    return <OtherAccountCard target={target} email={email} homeSlug={homeSlug} />;
  }
  if (status === "authenticated" && account !== "error") {
    return <FullScreenLoader label="Entrando…" />;
  }
  return children;
}

function OtherAccountCard({
  target,
  email,
  homeSlug,
}: {
  target: LoginTarget;
  email: string | null;
  homeSlug: string | null;
}) {
  const [leaving, setLeaving] = useState(false);

  async function switchAccount() {
    setLeaving(true);
    try {
      await signOutUser();
      // Recarga completa: no quedan rutas ocultas ni estado de la cuenta anterior (hotfix 1.0.1).
      window.location.reload();
    } catch (error) {
      logger.authError("LoginSessionGate.switchAccount", error);
      toast.error("No se pudo cerrar sesión. Intenta de nuevo.");
      setLeaving(false);
    }
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Entra a {target.name}</CardTitle>
        <CardDescription>
          Tienes la sesión abierta con{" "}
          {email ? <strong className="text-foreground">{email}</strong> : "otra cuenta"}, que no es
          del equipo de {target.name}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {/* Llamativo (1.0.2): cambiar de cuenta cierra la sesión actual, y no era evidente. */}
        <div
          role="alert"
          className="flex gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-foreground"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          <p>
            Para entrar a {target.name} con otra cuenta se <strong>cierra la sesión</strong> de{" "}
            {email ? <strong className="break-all">{email}</strong> : "tu cuenta actual"} en este
            navegador. Para volver a ella tendrás que iniciar sesión otra vez.
          </p>
        </div>
        <Button className="w-full" disabled={leaving} onClick={switchAccount}>
          {leaving ? <Loader2 className="animate-spin" /> : <LogOut />}
          Cerrar sesión y entrar con otra cuenta
        </Button>
        {homeSlug && (
          <Button asChild variant="ghost" className="w-full">
            <Link href={`/${homeSlug}/inicio`}>Ir a mi bodega</Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
