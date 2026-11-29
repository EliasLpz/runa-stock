"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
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

/**
 * Lo que la cotización, la nota de venta y la remisión dicen de la bodega (Ajustes 2). El logo y
 * el color salen de Marca; aquí sólo se decide si el logo va.
 */
export function PdfSettingsForm({
  workspaceId,
  settings,
  workspaceName,
  brandHref,
  hasLogo,
}: {
  workspaceId: string;
  settings: PdfSettings;
  workspaceName: string;
  brandHref: string;
  hasLogo: boolean;
}) {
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
      contactLine: settings.contactLine ?? "",
      footer: settings.footer ?? "",
      validDays: String(settings.validDays),
      showLogo: settings.showLogo,
    },
  });

  async function onSubmit(values: PdfSettingsInput) {
    try {
      await savePdfSettings(workspaceId, values);
      reset(values);
      toast.success("Documentos guardados");
    } catch {
      toast.error("No se pudieron guardar los documentos");
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4"
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pdf-name">Nombre en los documentos</Label>
          <Input id="pdf-name" placeholder={workspaceName} {...register("businessName")} />
          {errors.businessName && (
            <p className="text-xs text-destructive">{errors.businessName.message}</p>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pdf-days">Vigencia de las cotizaciones (días)</Label>
          <Input
            id="pdf-days"
            inputMode="numeric"
            className="font-mono"
            aria-invalid={Boolean(errors.validDays)}
            {...register("validDays")}
          />
          {errors.validDays ? (
            <p className="text-xs text-destructive">{errors.validDays.message}</p>
          ) : (
            <p className="text-xs text-muted-foreground">Se propone en cada cotización nueva.</p>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pdf-contact">Datos de contacto</Label>
        <Input
          id="pdf-contact"
          placeholder="Teléfono · correo · dirección"
          {...register("contactLine")}
        />
        <p className="text-xs text-muted-foreground">
          Van bajo el nombre, en todos los documentos.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="pdf-footer">Pie de página</Label>
        <Textarea
          id="pdf-footer"
          rows={3}
          placeholder="Cuentas para transferir, horario, políticas o un agradecimiento."
          {...register("footer")}
        />
        {errors.footer && <p className="text-xs text-destructive">{errors.footer.message}</p>}
      </div>
      <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="pdf-logo">Poner el logo</Label>
          <p className="text-xs text-muted-foreground">
            {hasLogo ? "El logo y el color salen de " : "Todavía no subes un logo; se sube en "}
            <Link href={brandHref} className="text-primary-text underline-offset-4 hover:underline">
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
      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting || !isDirty}>
          {isSubmitting ? <Loader2 className="animate-spin" /> : <Save />}
          Guardar
        </Button>
      </div>
    </form>
  );
}
