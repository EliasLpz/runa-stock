"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  createPdfCondition,
  groupByCategory,
  PDF_CONDITION_CATEGORIES,
  PDF_CONDITION_CATEGORY_HINTS,
  PDF_CONDITION_CATEGORY_LABELS,
  pdfConditionInputSchema,
  setPdfConditionArchived,
  updatePdfCondition,
  type PdfCondition,
  type PdfConditionInput,
} from "@/entities/pdf-settings";
import { ArchiveToggleButton } from "@/shared/ui/archive-toggle-button";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/responsive-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";

function ConditionDialog({
  workspaceId,
  condition,
  trigger,
}: {
  workspaceId: string;
  condition?: PdfCondition;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const values = (): PdfConditionInput => ({
    title: condition?.title ?? "",
    body: condition?.body ?? "",
    category: condition?.category ?? "payment",
    defaultOn: condition?.defaultOn ?? false,
  });
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PdfConditionInput>({
    resolver: zodResolver(pdfConditionInputSchema),
    defaultValues: values(),
  });

  const category = useWatch({ control, name: "category" });

  async function onSubmit(input: PdfConditionInput) {
    try {
      if (condition) await updatePdfCondition(workspaceId, condition.id, input);
      else await createPdfCondition(workspaceId, input);
      toast.success(condition ? "Condición actualizada" : "Condición guardada");
      setOpen(false);
    } catch {
      toast.error("No se pudo guardar la condición");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset(values());
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="contents">
          <DialogHeader>
            <DialogTitle>{condition ? "Editar condición" : "Nueva condición"}</DialogTitle>
            <DialogDescription>
              Se copia como texto a la cotización: cambiarla después no toca las ya hechas.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="condition-category">Grupo</Label>
              <Controller
                control={control}
                name="category"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="condition-category" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PDF_CONDITION_CATEGORIES.map((option) => (
                        <SelectItem key={option} value={option}>
                          {PDF_CONDITION_CATEGORY_LABELS[option]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <p className="text-xs text-muted-foreground">
                {PDF_CONDITION_CATEGORY_HINTS[category]}
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="condition-title">Título</Label>
              <Input
                id="condition-title"
                placeholder="Ej. Forma de pago"
                aria-invalid={Boolean(errors.title)}
                {...register("title")}
              />
              {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="condition-body">Texto</Label>
              <Textarea
                id="condition-body"
                rows={4}
                placeholder="Ej. 50% de anticipo y el resto al entregar."
                aria-invalid={Boolean(errors.body)}
                {...register("body")}
              />
              {errors.body && <p className="text-xs text-destructive">{errors.body.message}</p>}
            </div>
            <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
              <div className="flex flex-col gap-0.5">
                <Label htmlFor="condition-default">Ponerla siempre</Label>
                <p className="text-xs text-muted-foreground">
                  Cada cotización nueva nace con ella; se puede quitar en cada una.
                </p>
              </div>
              <Controller
                control={control}
                name="defaultOn"
                render={({ field }) => (
                  <Switch
                    id="condition-default"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Condiciones guardadas para las cotizaciones (Ajustes 2, patrón de Runa Forge). */
export function PdfConditionsManager({
  workspaceId,
  conditions,
}: {
  workspaceId: string;
  conditions: PdfCondition[];
}) {
  const [showArchived, setShowArchived] = useState(false);
  const visible = conditions.filter((condition) => Boolean(condition.archivedAt) === showArchived);
  const archivedCount = conditions.filter((condition) => condition.archivedAt).length;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-base font-semibold text-foreground">Condiciones guardadas</h2>
          <p className="text-sm text-muted-foreground">
            Pago, entregas, garantía… Las eliges al hacer una cotización en vez de escribirlas cada
            vez.
          </p>
        </div>
        <ConditionDialog
          workspaceId={workspaceId}
          trigger={
            <Button size="sm">
              <Plus />
              Nueva condición
            </Button>
          }
        />
      </div>
      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {showArchived ? "No hay condiciones archivadas." : "Todavía no guardas condiciones."}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {groupByCategory(visible).map((group) => (
            <div key={group.category} className="flex flex-col gap-2">
              <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {PDF_CONDITION_CATEGORY_LABELS[group.category]}{" "}
                <span className="font-mono">({group.items.length})</span>
              </h3>
              <ul className="flex flex-col gap-2">
                {group.items.map((condition) => (
                  <li
                    key={condition.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-3"
                  >
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                        {condition.title}
                        {condition.defaultOn && <Badge variant="outline">Siempre</Badge>}
                      </span>
                      <p className="text-sm whitespace-pre-line text-muted-foreground">
                        {condition.body}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      {!condition.archivedAt && (
                        <ConditionDialog
                          workspaceId={workspaceId}
                          condition={condition}
                          trigger={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Editar ${condition.title}`}
                            >
                              <Pencil />
                            </Button>
                          }
                        />
                      )}
                      <ArchiveToggleButton
                        iconOnly
                        archived={Boolean(condition.archivedAt)}
                        noun={`"${condition.title}"`}
                        description="Deja de ofrecerse en las cotizaciones nuevas. Las cotizaciones que ya la llevan no cambian."
                        onToggle={(archive) =>
                          setPdfConditionArchived(workspaceId, condition.id, archive)
                        }
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {(archivedCount > 0 || showArchived) && (
        <Button
          variant="ghost"
          size="sm"
          className="w-fit"
          onClick={() => setShowArchived((current) => !current)}
        >
          {showArchived ? "Ver las activas" : `Ver archivadas (${archivedCount})`}
        </Button>
      )}
    </section>
  );
}
