"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { FullScreenLoader } from "@/shared/ui/full-screen-loader";
import { useSettingsTabs } from "@/widgets/app-layout";

/** `/ajustes` abre la primera pestaña disponible en la ubicación activa. */
function RedirectToFirstTab() {
  const router = useRouter();
  const slug = useCurrentWorkspaceSlug();
  const tabs = useSettingsTabs();
  const first = tabs[0]?.path ?? null;

  useEffect(() => {
    if (first) router.replace(`/${slug}${first}`);
  }, [first, router, slug]);

  if (!first) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        No hay ajustes disponibles en esta ubicación.
      </p>
    );
  }
  return <FullScreenLoader label="Abriendo ajustes…" />;
}

export function SettingsIndexScreen() {
  // Sin guarda de módulo: las pestañas ya dicen qué ve cada rol (ventas, sólo la tienda).
  return <RedirectToFirstTab />;
}
