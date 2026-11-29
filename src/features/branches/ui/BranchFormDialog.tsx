"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  branchInputSchema,
  createBranch,
  PAYMENT_MODE_LABELS,
  PAYMENT_MODES,
  updateBranch,
  type Branch,
  type BranchInput,
} from "@/entities/branch";
import { CONTACT_ROLE_LABELS, useContacts } from "@/entities/contact";
import { useCurrentWorkspaceSlug } from "@/entities/session";
import { logger } from "@/shared/lib/logger";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

type BranchFormDialogProps = {
  workspaceId: string;
  /** Sin `branch` es alta; con `branch`, edición. */
  branch?: Branch;
  trigger: React.ReactNode;
};

/** Alta o edición de un punto (nombre, contacto y modo de pago por defecto). */
export function BranchFormDialog({ workspaceId, branch, trigger }: BranchFormDialogProps) {
  const [open, setOpen] = useState(false);
  const slug = useCurrentWorkspaceSlug();
  // El directorio sólo se lee con el diálogo abierto (encargados primero).
  const { contacts } = useContacts(open ? workspaceId : null);
  const pickable = contacts
    .filter((contact) => !contact.archivedAt)
    .sort((a, b) => Number(b.role === "manager") - Number(a.role === "manager"));
  const [pickedId, setPickedId] = useState<string | undefined>(undefined);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<BranchInput>({
    resolver: zodResolver(branchInputSchema),
    defaultValues: {
      name: branch?.name ?? "",
      contactName: branch?.contactName ?? "",
      phone: branch?.phone ?? "",
      defaultPaymentMode: branch?.defaultPaymentMode ?? "consignment",
      defaultMarkupPct:
        branch?.defaultMarkupPct === null || branch?.defaultMarkupPct === undefined
          ? ""
          : String(branch.defaultMarkupPct),
    },
  });

  async function onSubmit(values: BranchInput) {
    try {
      if (branch) {
        await updateBranch(workspaceId, branch.id, values);
        toast.success("Punto actualizado");
      } else {
        await createBranch(workspaceId, values);
        toast.success("Punto creado");
        reset();
      }
      setOpen(false);
    } catch (error) {
      logger.firestoreError("BranchFormDialog.onSubmit", error, {
        path: `workspaces/${workspaceId}/branches`,
      });
      toast.error("No se pudo guardar el punto");
    }
  }

  function handleOpenChange(next: boolean) {
    if (next) setPickedId(undefined);
    setOpen(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{branch ? "Editar punto" : "Nuevo punto"}</DialogTitle>
          <DialogDescription>
            Un punto es cada lugar que revende tu mercancía, con su propia gente.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="branch-name">Nombre</Label>
            <Input
              id="branch-name"
              placeholder="Punto Centro"
              aria-invalid={Boolean(errors.name)}
              {...register("name")}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="branch-pick-contact">Encargado del directorio</Label>
            {pickable.length > 0 ? (
              <Select
                value={pickedId}
                onValueChange={(contactId) => {
                  const contact = pickable.find((item) => item.id === contactId);
                  if (!contact) return;
                  setPickedId(contactId);
                  setValue("contactName", contact.name, { shouldDirty: true });
                  setValue("phone", contact.phone ?? "", { shouldDirty: true });
                }}
              >
                <SelectTrigger id="branch-pick-contact" className="w-full">
                  <SelectValue placeholder="Elige un contacto para llenar nombre y teléfono" />
                </SelectTrigger>
                <SelectContent>
                  {pickable.map((contact) => (
                    <SelectItem key={contact.id} value={contact.id}>
                      {contact.name}
                      <span className="text-muted-foreground">
                        {" "}
                        · {CONTACT_ROLE_LABELS[contact.role]}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Los encargados se dan de alta en{" "}
              <Link href={`/${slug}/directorio`} className="text-primary-text hover:underline">
                Directorio
              </Link>
              . También puedes escribirlo a mano.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="branch-contact">Encargado</Label>
              <Input id="branch-contact" {...register("contactName")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="branch-phone">Teléfono</Label>
              <Input
                id="branch-phone"
                type="tel"
                inputMode="tel"
                className="font-mono"
                {...register("phone")}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="branch-payment">Forma de pago por defecto</Label>
            <Controller
              control={control}
              name="defaultPaymentMode"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="branch-payment" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_MODES.map((mode) => (
                      <SelectItem key={mode} value={mode}>
                        {PAYMENT_MODE_LABELS[mode]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <p className="text-xs text-muted-foreground">
              Es el valor por defecto de cada asignación; se puede cambiar en cada una.
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="branch-markup">Margen sobre precio directo (%)</Label>
            <Input
              id="branch-markup"
              inputMode="numeric"
              className="font-mono"
              placeholder="Ej. 10"
              aria-invalid={!!errors.defaultMarkupPct}
              {...register("defaultMarkupPct")}
            />
            {errors.defaultMarkupPct ? (
              <p className="text-xs text-destructive">{errors.defaultMarkupPct.message}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Para sugerir el precio a punto cuando todavía no le has asignado ese producto.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {branch ? "Guardar" : "Crear punto"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
