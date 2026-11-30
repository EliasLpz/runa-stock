"use client";

import { Lock } from "lucide-react";
import { useActiveLocation } from "@/entities/location";
import { canSeeModule, type AppModule } from "@/entities/team";

/**
 * Muestra el módulo sólo si el rol en la ubicación activa lo permite (matriz §9.2). Es
 * visibilidad: lo que de verdad se puede leer o escribir lo deciden las reglas y las rutas.
 */
export function ModuleGuard({
  module,
  children,
}: {
  module: AppModule;
  children: React.ReactNode;
}) {
  const { locationId, role, name } = useActiveLocation();
  if (locationId && canSeeModule(module, locationId, role)) return children;

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-border bg-card p-8 text-center">
      <Lock className="size-6 text-muted-foreground" aria-hidden />
      <h1 className="text-lg font-semibold text-foreground">Sin acceso en esta ubicación</h1>
      <p className="text-sm text-muted-foreground">
        Tu rol en {name ?? "esta ubicación"} no incluye este módulo. Cambia de ubicación arriba o
        pide acceso a quien administra la bodega.
      </p>
    </div>
  );
}
