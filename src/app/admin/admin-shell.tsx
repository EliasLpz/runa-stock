"use client";

import { ArrowLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { AuthGuard, LogoutButton } from "@/features/auth";
import { useCurrentUserId, useSessionStore } from "@/entities/session";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { Button } from "@/shared/ui/button";
import { BrandMark } from "@/shared/ui/brand-mark";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { StatusScreen } from "@/shared/ui/status-screen";

function AdminGate({ children }: { children: React.ReactNode }) {
  const uid = useCurrentUserId();
  const username = useSessionStore((state) => state.homeSlug);
  const { profile, isLoading } = useUserProfile(uid);

  if (isLoading) return <FullScreenLoader />;
  if (!isPlatformAdmin(profile) || profile?.status !== "active") {
    return (
      <StatusScreen
        icon={ShieldAlert}
        title="Sólo super admin"
        description="Esta sección es para administrar la plataforma."
      >
        {username && (
          <Button asChild variant="outline">
            <Link href={`/${username}/inicio`}>Ir a mi bodega</Link>
          </Button>
        )}
      </StatusScreen>
    );
  }

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-30 box-content flex h-14 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur md:px-6">
        <div className="flex items-center gap-2">
          <BrandMark />
          <span className="font-mono text-sm font-semibold tracking-tight text-foreground">
            SUPER ADMIN
          </span>
        </div>
        <div className="flex items-center gap-1">
          {username && (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/${username}/inicio`}>
                <ArrowLeft className="size-4" />
                Mi bodega
              </Link>
            </Button>
          )}
          <LogoutButton collapsed />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-16 md:p-6">{children}</main>
    </div>
  );
}

/** `/admin` suelto: redirige al panel (`/{slug}/admin`) y sólo se queda aquí si la cuenta no tiene
 * bodega. Lo protege la sesión y el rol, y las reglas/rutas lo vuelven a exigir. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <AdminGate>{children}</AdminGate>
    </AuthGuard>
  );
}
