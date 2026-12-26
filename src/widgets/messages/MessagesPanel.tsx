"use client";

import { Info } from "lucide-react";
import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { canEditMessages, useMessageSettings } from "@/entities/messaging";
import { useCurrentUserId, useCurrentWorkspaceId } from "@/entities/session";
import { MessageSettingsForm } from "@/features/whatsapp-share";
import { Skeleton } from "@/shared/ui/skeleton";
import { HelpHint } from "@/shared/ui/help-hint";

function when(ms: number) {
  return new Date(ms).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Ajustes → Mensajes (Fase 20): los textos de WhatsApp de la ubicación activa. Los edita su admin
 * (en un punto, por acceso propio, como los datos de pago); los demás los ven.
 */
export function MessagesPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const uid = useCurrentUserId();
  const { locationId, role, name } = useActiveLocation();
  const { settings, isLoading } = useMessageSettings(locationId ? workspaceId : null, locationId);
  if (!locationId) return null;
  const atMain = locationId === MAIN_LOCATION_ID;
  const canEdit = canEditMessages({ locationId, isOwner: uid === workspaceId, role });
  const placeName = atMain ? "la bodega principal" : (name ?? "este punto");

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Mensajes</h1>
        <p className="text-sm text-muted-foreground">
          Lo que dice cada botón de WhatsApp de {placeName}.{" "}
          <HelpHint label="Cómo funcionan los mensajes">
            Al tocar el botón se abre WhatsApp con el mensaje listo; tú sólo le das enviar. La nota
            y la cotización llevan un enlace donde el cliente las ve y descarga el PDF.
          </HelpHint>
        </p>
      </div>
      {!canEdit && (
        <div className="flex gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
          <p className="text-muted-foreground">
            {atMain
              ? "Sólo el admin de la bodega principal cambia estos mensajes."
              : `Sólo el admin de ${placeName} cambia sus mensajes, desde su propio acceso.`}
          </p>
        </div>
      )}
      {isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <>
          {settings?.updatedAt && (
            <p className="-mt-3 text-xs text-muted-foreground">
              Último cambio: {when(settings.updatedAt)}
              {settings.updatedByName ? ` · ${settings.updatedByName}` : ""}
            </p>
          )}
          <MessageSettingsForm
            key={`${locationId}-${settings?.updatedAt ?? 0}`}
            workspaceId={workspaceId}
            locationId={locationId}
            settings={settings}
            canEdit={canEdit}
          />
        </>
      )}
    </div>
  );
}
