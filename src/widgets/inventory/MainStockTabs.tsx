"use client";

import { useState } from "react";
import { useUrlAction } from "@/shared/hooks/useUrlAction";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { InventoryPanel } from "./InventoryPanel";
import { LocationInventoryPanel } from "./LocationInventoryPanel";

type View = "todas" | "precios";

/**
 * Existencias de la bodega principal (Fase 28, D-28.5): antes eran dos entradas del menú
 * ("Inventario" y "Existencias") que para quien las usa son lo mismo. Ahora es una sola, con dos
 * vistas: todo lo que hay en todas las ubicaciones (piezas, estado, meter mercancía, mandar a un
 * punto) y la principal por calidad con su precio y la tienda en línea. Cada panel conserva su
 * lógica; sólo cede el título.
 */
export function MainStockTabs({ showAll, showOwn }: { showAll: boolean; showOwn: boolean }) {
  const [chosen, setChosen] = useState<View>(showAll ? "todas" : "precios");
  // "Meter mercancía" vive en la vista de todas: el acceso directo la abre aunque estuvieras en la
  // otra (derivado, sin efecto).
  const entry = useUrlAction("entrada");
  const view: View = entry.requested && showAll ? "todas" : chosen;
  const both = showAll && showOwn;

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Existencias</h1>
        <p className="text-sm text-muted-foreground">
          {view === "todas"
            ? "Lo que hay en todas tus ubicaciones y en qué estado."
            : "Lo que hay en la principal, por calidad, con su precio."}
        </p>
      </div>
      {both ? (
        <Tabs value={view} onValueChange={(next) => setChosen(next as View)}>
          <TabsList className="w-fit">
            <TabsTrigger value="todas">Todas las ubicaciones</TabsTrigger>
            <TabsTrigger value="precios">Precios y tienda</TabsTrigger>
          </TabsList>
          <TabsContent value="todas" className="pt-2">
            <InventoryPanel embedded />
          </TabsContent>
          <TabsContent value="precios" className="pt-2">
            <LocationInventoryPanel embedded />
          </TabsContent>
        </Tabs>
      ) : showAll ? (
        <InventoryPanel embedded />
      ) : (
        <LocationInventoryPanel embedded />
      )}
    </div>
  );
}
