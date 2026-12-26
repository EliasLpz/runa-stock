"use client";

import { useActiveLocation } from "@/entities/location";
import { useLocationContact, usePdfSettings } from "@/entities/pdf-settings";
import { useCurrentUserId, useCurrentWorkspaceId, useSessionStore } from "@/entities/session";
import { LocationContactForm } from "@/features/pdf-settings";
import { Skeleton } from "@/shared/ui/skeleton";
import { HelpHint } from "@/shared/ui/help-hint";

/**
 * Ajustes → Documentos PDF en un punto (1.1.6): sus datos de contacto. Salen en sus notas de venta y
 * cotizaciones, en el seguimiento de los pedidos de su tienda y como "responder a" de los correos de
 * esos pedidos. Lo vacío se toma de la bodega.
 *
 * Decisión de Elias (30-nov-2026): sólo el admin del punto los cambia. El dueño (admin en todas
 * por ser dueño) los ve sin poder editarlos; la regla de `firestore.rules` dice lo mismo.
 */
export function LocationContactPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const uid = useCurrentUserId();
  const displayName = useSessionStore((state) => state.user?.displayName ?? null);
  const { locationId, role, name } = useActiveLocation();
  const isAdmin = role === "admin";
  const readOnly = !isAdmin || uid === workspaceId;
  const { settings, isLoading: baseLoading } = usePdfSettings(isAdmin ? workspaceId : null);
  const { contact, isLoading } = useLocationContact(
    isAdmin ? workspaceId : null,
    isAdmin ? locationId : null,
  );

  if (!isAdmin || !locationId) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Los datos de contacto del punto los llena su admin.
      </p>
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Datos de contacto del punto
        </h1>
        <p className="text-sm text-muted-foreground">
          {name ?? "Punto"}: cómo te contactan tus clientes.{" "}
          <HelpHint label="Dónde salen estos datos">
            Salen en tus notas de venta y cotizaciones y en el seguimiento de los pedidos de tu
            tienda; si llenas el correo, ahí te llegan las respuestas. Lo que dejes vacío se toma de
            la bodega. El logo, los colores, el RFC y el pie de página son de la bodega.
          </HelpHint>
        </p>
        {readOnly && (
          <p className="text-sm text-muted-foreground">
            Como dueño los ves, pero los llena el admin de este punto.
          </p>
        )}
      </div>
      {isLoading || baseLoading ? (
        <Skeleton className="h-60 w-full" />
      ) : (
        <LocationContactForm
          key={`${locationId}-${contact?.updatedAt ?? 0}`}
          workspaceId={workspaceId}
          locationId={locationId}
          contact={contact}
          base={settings}
          actorName={displayName}
          readOnly={readOnly}
        />
      )}
    </div>
  );
}
