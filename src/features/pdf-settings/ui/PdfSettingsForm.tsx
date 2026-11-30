"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, Loader2, Save } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  pdfSettingsInputSchema,
  savePdfSettings,
  type PdfSettings,
  type PdfSettingsInput,
} from "@/entities/pdf-settings";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/**
 * Lo que la cotización, la nota de venta y la remisión dicen del negocio (Ajustes 2 y 3). El logo
 * y el color salen de Marca; aquí se decide si el logo va, los datos de contacto (cada uno en su
 * campo), el pie, la vigencia y la marca de agua. "Guardar y ver ejemplo" guarda y abre una
 * cotización de muestra con lo guardado.
 */
export function PdfSettingsForm({
  workspaceId,
  settings,
  brandHref,
  hasLogo,
  onPreview,
}: {
  workspaceId: string;
  settings: PdfSettings;
  brandHref: string;
  hasLogo: boolean;
  /** Se llama ya guardado, con la vigencia guardada, para pintar el ejemplo. */
  onPreview: (validDays: number) => void;
}) {
  const [previewing, setPreviewing] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
    reset,
  } = useForm<PdfSettingsInput>({
    resolver: zodResolver(pdfSettingsInputSchema),
    defaultValues: {
      businessName: settings.businessName ?? "",
      phone: settings.phone ?? "",
      email: settings.email ?? "",
      address: settings.address ?? "",
      website: settings.website ?? "",
      taxId: settings.taxId ?? "",
      footer: settings.footer ?? "",
      validDays: String(settings.validDays),
      showLogo: settings.showLogo,
      taxPct: String(settings.taxPct),
      watermarkEnabled: settings.watermarkEnabled,
      watermarkText: settings.watermarkText ?? "",
    },
  });
  const watermarkEnabled = useWatch({ control, name: "watermarkEnabled" });
  const businessName = useWatch({ control, name: "businessName" });

  async function save(values: PdfSettingsInput, preview: boolean) {
    try {
      if (isDirty || !settings.updatedAt) {
        await savePdfSettings(workspaceId, values);
        reset(values);
        if (!preview) toast.success("Documentos guardados");
      }
      if (preview) onPreview(Number(values.validDays));
    } catch {
      toast.error("No se pudieron guardar los documentos");
    }
  }

  return (
    <form
      onSubmit={handleSubmit((values) => save(values, false))}
      className="flex flex-col gap-5 rounded-xl border border-border bg-card p-4"
      noValidate
    >
      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-medium text-foreground">Tu negocio</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="pdf-name"
            label="Nombre del negocio"
            error={errors.businessName?.message}
            hint="Sale arriba, junto al logo. Vacío: sólo el logo."
          >
            <Input
              id="pdf-name"
              placeholder="Como te conocen tus clientes"
              {...register("businessName")}
            />
          </Field>
          <Field id="pdf-tax" label="RFC (opcional)" error={errors.taxId?.message}>
            <Input id="pdf-tax" className="font-mono uppercase" {...register("taxId")} />
          </Field>
          <Field id="pdf-phone" label="Teléfono o WhatsApp" error={errors.phone?.message}>
            <Input
              id="pdf-phone"
              type="tel"
              inputMode="tel"
              className="font-mono"
              {...register("phone")}
            />
          </Field>
          <Field id="pdf-email" label="Correo" error={errors.email?.message}>
            <Input
              id="pdf-email"
              type="email"
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
            />
          </Field>
          <Field id="pdf-web" label="Sitio web o redes" error={errors.website?.message}>
            <Input id="pdf-web" placeholder="tunegocio.com" {...register("website")} />
          </Field>
          <Field id="pdf-address" label="Dirección" error={errors.address?.message}>
            <Input
              id="pdf-address"
              placeholder="Calle, número, colonia, ciudad"
              {...register("address")}
            />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">
          Lo que llenes sale en una línea bajo el nombre, en los tres documentos.
        </p>
      </section>

      <section className="flex flex-col gap-4 border-t border-border pt-4">
        <h2 className="text-sm font-medium text-foreground">Documento</h2>
        <Field
          id="pdf-days"
          label="Vigencia de las cotizaciones (días)"
          error={errors.validDays?.message}
          hint="Se propone en cada cotización nueva."
        >
          <Input
            id="pdf-days"
            inputMode="numeric"
            className="font-mono sm:max-w-40"
            aria-invalid={Boolean(errors.validDays)}
            {...register("validDays")}
          />
        </Field>
        <Field
          id="pdf-tax-pct"
          label="IVA incluido en tus precios (%)"
          error={errors.taxPct?.message}
          hint="No se suma: la cotización dice cuánto de su total es IVA. 0 si no lo desglosas."
        >
          <Input
            id="pdf-tax-pct"
            inputMode="decimal"
            className="font-mono sm:max-w-40"
            aria-invalid={Boolean(errors.taxPct)}
            {...register("taxPct")}
          />
        </Field>
        <Field id="pdf-footer" label="Pie de página" error={errors.footer?.message}>
          <Textarea
            id="pdf-footer"
            rows={3}
            placeholder="Cuentas para transferir, horario, políticas o un agradecimiento."
            {...register("footer")}
          />
        </Field>
        <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
          <div className="flex flex-col gap-0.5">
            <Label htmlFor="pdf-logo">Poner el logo</Label>
            <p className="text-xs text-muted-foreground">
              {hasLogo
                ? "El logo y el color de los títulos salen de "
                : "Todavía no subes un logo; el logo y el color se ponen en "}
              <Link
                href={brandHref}
                className="text-primary-text underline-offset-4 hover:underline"
              >
                Marca
              </Link>
              .
            </p>
          </div>
          <Controller
            control={control}
            name="showLogo"
            render={({ field }) => (
              <Switch id="pdf-logo" checked={field.value} onCheckedChange={field.onChange} />
            )}
          />
        </div>
        <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <Label htmlFor="pdf-watermark">Marca de agua</Label>
              <p className="text-xs text-muted-foreground">
                Un texto grande y claro en diagonal, de fondo, en cada página.
              </p>
            </div>
            <Controller
              control={control}
              name="watermarkEnabled"
              render={({ field }) => (
                <Switch id="pdf-watermark" checked={field.value} onCheckedChange={field.onChange} />
              )}
            />
          </div>
          {watermarkEnabled && (
            <Field
              id="pdf-watermark-text"
              label="Texto"
              error={errors.watermarkText?.message}
              hint="Vacío: el nombre del negocio."
            >
              <Input
                id="pdf-watermark-text"
                maxLength={40}
                placeholder={businessName.trim() || "Ej. ORIGINAL"}
                {...register("watermarkText")}
              />
            </Field>
          )}
        </div>
      </section>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting || previewing}
          onClick={() => {
            setPreviewing(true);
            void handleSubmit((values) => save(values, true))().finally(() => setPreviewing(false));
          }}
        >
          {previewing ? <Loader2 className="animate-spin" /> : <Eye />}
          {isDirty ? "Guardar y ver ejemplo" : "Ver ejemplo"}
        </Button>
        <Button type="submit" disabled={isSubmitting || previewing || !isDirty}>
          {isSubmitting && !previewing ? <Loader2 className="animate-spin" /> : <Save />}
          Guardar
        </Button>
      </div>
    </form>
  );
}
