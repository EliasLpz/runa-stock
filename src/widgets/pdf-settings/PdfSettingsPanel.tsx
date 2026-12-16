"use client";

import { MAIN_LOCATION_ID, useActiveLocation } from "@/entities/location";
import { useState } from "react";
import { defaultTerms, usePdfConditions, usePdfSettings } from "@/entities/pdf-settings";
import { useCurrentWorkspaceId, useCurrentWorkspaceSlug } from "@/entities/session";
import { parseTheme, useWorkspace } from "@/entities/workspace";
import { PdfConditionsManager, PdfSettingsForm } from "@/features/pdf-settings";
import { Skeleton } from "@/shared/ui/skeleton";
import { HelpHint } from "@/shared/ui/help-hint";
import { PdfPreviewDialog } from "./PdfPreviewDialog";

/**
 * Documentos PDF (Ajustes 2): encabezado, pie y vigencia de la cotización, la nota de venta y la
 * remisión, más las condiciones guardadas. Lo cambia el admin de la principal.
 */
export function PdfSettingsPanel() {
  const workspaceId = useCurrentWorkspaceId();
  const slug = useCurrentWorkspaceSlug();
  const { locationId, role } = useActiveLocation();
  const allowed = locationId === MAIN_LOCATION_ID && role === "admin";
  const wid = allowed ? workspaceId : null;
  const { workspace } = useWorkspace(wid);
  const { settings, isLoading } = usePdfSettings(wid);
  const { conditions } = usePdfConditions(wid);
  const [preview, setPreview] = useState<{
    workspaceId: string;
    validDays: number;
    terms: string;
  } | null>(null);

  if (!allowed) {
    return (
      <p className="mx-auto max-w-md text-center text-sm text-muted-foreground">
        Los documentos los configura el admin de la bodega principal.
      </p>
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Documentos PDF</h1>
        <p className="text-sm text-muted-foreground">
          Cómo salen tus cotizaciones, notas de venta y remisiones.{" "}
          <HelpHint label="Datos de cada punto">
            Cada punto puede poner sus propios datos de contacto (lo llena su admin en Ajustes,
            estando en el punto); lo que deje vacío sale de aquí.
          </HelpHint>
        </p>
      </div>
      {isLoading ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <PdfSettingsForm
          key={settings.updatedAt ?? 0}
          workspaceId={workspaceId}
          settings={settings}
          brandHref={`/${slug}/marca`}
          hasLogo={Boolean(parseTheme(workspace?.theme).logoUrl)}
          onPreview={(validDays) =>
            setPreview({ workspaceId, validDays, terms: defaultTerms(conditions) })
          }
        />
      )}
      <PdfConditionsManager workspaceId={workspaceId} conditions={conditions} />
      <PdfPreviewDialog request={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
