"use client";

import { Link2 } from "lucide-react";
import { defaultShareDescription, SHARE_DESCRIPTION_MAX } from "@/entities/workspace";
import { Label } from "@/shared/ui/label";
import { CustomDomainNote } from "@/shared/ui/custom-domain-note";
import { Textarea } from "@/shared/ui/textarea";

/**
 * Lo que se ve al compartir el enlace de la bodega por WhatsApp, Facebook o Telegram (1.2.3):
 * nombre, descripción, imagen y dominio. La descripción es opcional; vacía, va una general que
 * sirve igual a la tienda que al acceso del equipo (`defaultShareDescription`). La vista previa
 * imita la tarjeta de WhatsApp con los tokens del panel.
 */
export function SharePreviewSection({
  businessName,
  description,
  onDescriptionChange,
  image,
  link,
  hasDomain,
  disabled,
}: {
  businessName: string;
  description: string;
  onDescriptionChange: (value: string) => void;
  /** Ícono de la app o, sin él, el logo (lo mismo que usa el servidor). */
  image: string | null;
  /** Enlace sin protocolo: el dominio propio o `plataforma/{enlace}`. */
  link: string;
  /** Sin dominio propio la vista previa funciona igual; sólo se avisa del extra (1.2.5). */
  hasDomain: boolean;
  disabled: boolean;
}) {
  const fallback = defaultShareDescription(businessName);
  const shown = description.trim() || fallback;
  const length = description.trim().length;
  const host = link.split("/")[0] ?? link;

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold text-foreground">Al compartir tu enlace</h2>
        <p className="text-sm text-muted-foreground">
          Cómo se ve tu enlace en WhatsApp, Facebook o Telegram. El mismo enlace lleva a tu tienda o
          al acceso de tu equipo, así que conviene un texto que sirva para los dos.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="brand-share-description">Descripción</Label>
          <Textarea
            id="brand-share-description"
            rows={3}
            placeholder={fallback}
            maxLength={SHARE_DESCRIPTION_MAX}
            value={description}
            disabled={disabled}
            onChange={(event) => onDescriptionChange(event.target.value)}
          />
          <div className="flex items-start justify-between gap-3 text-xs text-muted-foreground">
            <p>
              Opcional. Si la dejas vacía se usa «{fallback}». WhatsApp guarda la vista previa un
              rato: en enlaces ya compartidos el cambio puede tardar en verse.
            </p>
            <span className="shrink-0 font-mono">
              {length}/{SHARE_DESCRIPTION_MAX}
            </span>
          </div>
        </div>

        <figure className="flex flex-col gap-1.5">
          <figcaption className="text-xs font-medium text-muted-foreground">
            Así se vería en WhatsApp
          </figcaption>
          <div className="flex justify-end rounded-xl bg-muted p-3">
            <div className="flex w-full max-w-sm flex-col gap-1.5 rounded-lg bg-background p-1.5 shadow-sm">
              <div className="flex gap-2 overflow-hidden rounded-md bg-muted">
                {image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- vista previa local o de Storage
                  <img src={image} alt="" className="size-20 shrink-0 object-cover" />
                ) : (
                  <div className="flex size-20 shrink-0 items-center justify-center text-muted-foreground">
                    <Link2 className="size-6" aria-hidden />
                  </div>
                )}
                <div className="flex min-w-0 flex-col justify-center gap-0.5 py-2 pr-2">
                  <p className="truncate text-sm font-semibold text-foreground">{businessName}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{shown}</p>
                  <p className="truncate text-xs text-muted-foreground">{host}</p>
                </div>
              </div>
              <p className="px-1.5 pb-0.5 text-sm break-all text-primary-text underline underline-offset-2">
                https://{link}
              </p>
            </div>
          </div>
          {!hasDomain && (
            <CustomDomainNote className="text-xs">
              Con dominio propio, tu enlace se comparte con tu dirección (por ejemplo tunegocio.mx)
              en lugar de {host}.
            </CustomDomainNote>
          )}
          {!image && (
            <p className="text-xs text-muted-foreground">
              Sin ícono de la app ni logo, WhatsApp enseña la tarjeta sin imagen.
            </p>
          )}
        </figure>
      </div>
    </section>
  );
}
