"use client";

import { AlertTriangle, ImagePlus, Loader2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { APP_NAME_MAX, type AppIcon } from "@/entities/workspace";
import {
  APP_ICON_MIN_SIDE,
  generateAppIcons,
  type GeneratedAppIcons,
} from "@/shared/lib/app-icons";
import { Button } from "@/shared/ui/button";
import { CustomDomainNote } from "@/shared/ui/custom-domain-note";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

/** Lo que el formulario de marca guarda del ícono: el que ya está, uno nuevo o ninguno. */
export type AppIconDraft =
  | { kind: "saved"; icon: AppIcon }
  | { kind: "new"; generated: GeneratedAppIcons }
  | { kind: "none" };

export type GeneratedPreviews = { square: string; round: string };

/**
 * URLs locales para ver los PNG generados antes de subirlos; se liberan al cambiar. Las crea
 * `BrandingForm`, que también enseña el ícono en la vista previa al compartir.
 */
export function useGeneratedPreviews(draft: AppIconDraft): GeneratedPreviews | null {
  const previews = useMemo(
    () =>
      draft.kind === "new"
        ? {
            square: URL.createObjectURL(draft.generated.files.icon512),
            round: URL.createObjectURL(draft.generated.files.maskable512),
          }
        : null,
    [draft],
  );
  useEffect(
    () => () => {
      if (!previews) return;
      URL.revokeObjectURL(previews.square);
      URL.revokeObjectURL(previews.round);
    },
    [previews],
  );
  return previews;
}

/**
 * App instalable en el dominio propio (1.2.0): ícono cuadrado y nombre corto. Se generan los PNG
 * aquí mismo (`generateAppIcons`) y se enseñan como quedan: recorte cuadrado (iPhone y escritorio)
 * y circular (Android). Sin ícono ni nombre, la app instalada se ve como Runa Stock. Sólo aplica en
 * el dominio propio: sin él, la sección queda deshabilitada con el aviso del extra (1.2.5), salvo
 * "Quitar" si quedó un ícono de antes.
 */
export function AppIconSection({
  businessName,
  draft,
  generated,
  onDraftChange,
  appName,
  onAppNameChange,
  hasDomain,
  disabled,
}: {
  businessName: string;
  draft: AppIconDraft;
  generated: GeneratedPreviews | null;
  onDraftChange: (draft: AppIconDraft) => void;
  appName: string;
  onAppNameChange: (value: string) => void;
  /** La bodega tiene dominio propio activo; sin él, en la plataforma la app es la de Runa Stock. */
  hasDomain: boolean;
  disabled: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const square = draft.kind === "saved" ? draft.icon.icon512 : (generated?.square ?? null);
  const round = draft.kind === "saved" ? draft.icon.maskable512 : (generated?.round ?? null);
  const small = draft.kind === "new" && draft.generated.sourceSide < APP_ICON_MIN_SIDE;
  const shownName = appName.trim() || businessName;
  const locked = disabled || !hasDomain;

  async function pick(file: File | undefined) {
    if (!file) return;
    setProcessing(true);
    try {
      onDraftChange({ kind: "new", generated: await generateAppIcons(file) });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo leer la imagen");
    } finally {
      setProcessing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold text-foreground">App en tu dominio</h2>
        <p className="text-sm text-muted-foreground">
          Ícono y nombre de la app cuando alguien la instala desde tu dominio propio, también el
          ícono de la pestaña. Aplica a la bodega y a todos sus puntos. Si no subes ícono, se ve
          como Runa Stock.
        </p>
      </div>
      {!hasDomain && (
        <CustomDomainNote>
          Disponible con dominio propio: tu app instalable con tu ícono y tu nombre, y tu tienda en
          tu propia dirección.
        </CustomDomainNote>
      )}

      <div className="flex flex-wrap items-end gap-6">
        <div className="flex items-end gap-4">
          {square ? (
            <>
              <figure className="flex flex-col items-center gap-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local o de Storage */}
                <img src={square} alt="" className="size-16 rounded-2xl border border-border" />
                <figcaption className="text-xs text-muted-foreground">iPhone</figcaption>
              </figure>
              {round && (
                <figure className="flex flex-col items-center gap-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local o de Storage */}
                  <img src={round} alt="" className="size-16 rounded-full border border-border" />
                  <figcaption className="max-w-20 truncate text-xs text-muted-foreground">
                    {shownName}
                  </figcaption>
                </figure>
              )}
            </>
          ) : (
            <div className="flex size-16 items-center justify-center rounded-2xl border border-dashed border-border text-muted-foreground">
              <ImagePlus className="size-5" aria-hidden />
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(event) => void pick(event.target.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={locked || processing}
            onClick={() => inputRef.current?.click()}
          >
            {processing ? <Loader2 className="animate-spin" /> : <ImagePlus />}
            {square ? "Cambiar ícono" : "Subir ícono"}
          </Button>
          {square && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || processing}
              onClick={() => onDraftChange({ kind: "none" })}
            >
              <X />
              Quitar
            </Button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Imagen cuadrada de {APP_ICON_MIN_SIDE} px o más (PNG, JPG o WEBP). Si tiene fondo de color,
        se continúa en las orillas; si es transparente, va sobre blanco (o negro si es clara).
      </p>
      {small && (
        <p className="flex items-start gap-2 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          La imagen mide menos de {APP_ICON_MIN_SIDE} px por lado: en pantallas grandes el ícono se
          verá borroso.
        </p>
      )}

      <div className="flex max-w-sm flex-col gap-1.5">
        <Label htmlFor="brand-app-name">Nombre de la app</Label>
        <Input
          id="brand-app-name"
          placeholder={businessName}
          maxLength={APP_NAME_MAX}
          value={appName}
          disabled={locked}
          onChange={(event) => onAppNameChange(event.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          {appName.trim().length > 12
            ? "Con más de 12 letras el teléfono lo corta bajo el ícono."
            : "Corto, como se ve bajo el ícono. Vacío y con ícono, se usa el nombre de la bodega."}
        </p>
      </div>
    </section>
  );
}
