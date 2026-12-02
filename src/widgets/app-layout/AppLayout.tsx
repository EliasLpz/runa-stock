"use client";

import { LegalAcceptanceGate } from "@/features/legal-acceptance";
import { PushNotificationsSync } from "@/features/push-notifications";
import { PwaInstallPrompt } from "@/features/pwa-install";
import { QuickSaleButton } from "@/features/sales";
import { useCurrentUserId, useCurrentWorkspaceSlug } from "@/entities/session";
import { BottomNav } from "./BottomNav";
import { LocationProvider } from "./LocationProvider";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

/** Armazón del panel de una bodega. Se monta dentro de `AuthGuard` + `WorkspaceGate`. */
export function AppLayout({ children }: { children: React.ReactNode }) {
  const userId = useCurrentUserId();
  const slug = useCurrentWorkspaceSlug();

  return (
    <LocationProvider>
      <div className="flex min-h-svh bg-background text-foreground">
        <LegalAcceptanceGate userId={userId} />
        <PushNotificationsSync userId={userId} />
        <Sidebar slug={slug} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          {/* Margen abajo para que el botón flotante de venta rápida no tape lo último (Ajustes 9). */}
          <main className="flex-1 p-4 pb-[calc(env(safe-area-inset-bottom,0px)+9rem)] md:p-6 md:pb-24">
            {children}
          </main>
          <BottomNav slug={slug} />
          <QuickSaleButton />
          <PwaInstallPrompt />
        </div>
      </div>
    </LocationProvider>
  );
}
