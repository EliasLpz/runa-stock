"use client";

import { useCurrentWorkspaceId } from "@/entities/session";
import { useWorkspace } from "@/entities/workspace";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

/** Inicio de la bodega. Fase 1: bienvenida; el tablero con indicadores llega con los módulos. */
export function WorkspaceHome() {
  const workspaceId = useCurrentWorkspaceId();
  const { workspace } = useWorkspace(workspaceId);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {workspace?.name ?? "Tu bodega"}
        </h1>
        <p className="text-sm text-muted-foreground">Tu bodega está activa.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Lo que sigue</CardTitle>
          <CardDescription>
            Aquí vas a ver tus puntos, tu catálogo, las compras por recibir y lo que te deben. Los
            módulos se irán encendiendo conforme estén listos.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Por ahora no hay nada que configurar.
        </CardContent>
      </Card>
    </div>
  );
}
