"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";
import { signOutUser } from "../api/auth";
import { logger } from "@/shared/lib/logger";

export function LogoutButton({ collapsed = false }: { collapsed?: boolean }) {
  const [isLoading, setIsLoading] = useState(false);

  async function handleLogout() {
    setIsLoading(true);
    try {
      await signOutUser();
      // Navegación completa, no `router.push` (hotfix 1.0.1): Next conserva ocultas las rutas ya
      // visitadas (`<Activity>`) con su DOM y su estado. Al cerrar sesión no debe quedar nada de
      // la bodega anterior (datos, marca, estado de módulo) para la siguiente cuenta.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a propósito
      window.location.assign("/login");
    } catch (error) {
      logger.authError("LogoutButton.handleLogout", error);
      toast.error("No se pudo cerrar sesión. Intenta de nuevo.");
      setIsLoading(false);
    }
  }

  return (
    <Button
      variant="ghost"
      size={collapsed ? "icon-sm" : "sm"}
      disabled={isLoading}
      onClick={handleLogout}
      title={collapsed ? "Cerrar sesión" : undefined}
      className={cn(
        "text-muted-foreground hover:text-destructive",
        !collapsed && "w-full justify-start",
      )}
    >
      <LogOut />
      {!collapsed && "Cerrar sesión"}
    </Button>
  );
}
