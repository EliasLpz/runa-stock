"use client";

import { HealthChecksPanel } from "@/features/diagnostics";
import { FeatureFlagsPanel } from "@/features/feature-flags";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { AdminAnnouncementsPanel } from "./AdminAnnouncementsPanel";
import { AdminDomainsPanel } from "./AdminDomainsPanel";
import { AdminUsersTable } from "./AdminUsersTable";
import { AdminWorkspacesTable } from "./AdminWorkspacesTable";

export function AdminConsole() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Plataforma</h1>
        <p className="text-sm text-muted-foreground">
          Aprueba bodegas nuevas, suspende las que no estén autorizadas y controla los módulos.
        </p>
      </div>
      <Tabs defaultValue="workspaces" className="gap-4">
        <TabsList>
          <TabsTrigger value="workspaces">Bodegas</TabsTrigger>
          <TabsTrigger value="users">Cuentas</TabsTrigger>
          <TabsTrigger value="domains">Dominios</TabsTrigger>
          <TabsTrigger value="flags">Módulos</TabsTrigger>
          <TabsTrigger value="news">Novedades</TabsTrigger>
          <TabsTrigger value="tests">Pruebas</TabsTrigger>
        </TabsList>
        <TabsContent value="workspaces">
          <AdminWorkspacesTable />
        </TabsContent>
        <TabsContent value="users">
          <AdminUsersTable />
        </TabsContent>
        <TabsContent value="domains">
          <AdminDomainsPanel />
        </TabsContent>
        <TabsContent value="flags">
          <FeatureFlagsPanel />
        </TabsContent>
        <TabsContent value="news">
          <AdminAnnouncementsPanel />
        </TabsContent>
        <TabsContent value="tests">
          <HealthChecksPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
