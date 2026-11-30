"use client";

import { ShieldAlert } from "lucide-react";
import { useCurrentUserId } from "@/entities/session";
import { isPlatformAdmin, useUserProfile } from "@/entities/user";
import { Skeleton } from "@/shared/ui/skeleton";
import { AdminConsole } from "@/widgets/admin";

/**
 * Consola de la plataforma dentro del panel, con su menú lateral como cualquier otro módulo. Vive
 * bajo la bodega desde la que se abre sólo por el armazón: lo que administra es toda la plataforma.
 * Que no la vea quien no es super admin es experiencia; las reglas y `/api/admin/*` lo exigen.
 */
export function AdminScreen() {
  const uid = useCurrentUserId();
  const { profile, isLoading } = useUserProfile(uid);

  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (!isPlatformAdmin(profile)) {
    return (
      <div className="flex flex-col items-center gap-2 py-16 text-center">
        <ShieldAlert className="size-8 text-muted-foreground" aria-hidden />
        <h1 className="text-lg font-semibold text-foreground">Sólo super admin</h1>
        <p className="text-sm text-muted-foreground">
          Esta sección es para administrar la plataforma.
        </p>
      </div>
    );
  }
  return <AdminConsole />;
}
