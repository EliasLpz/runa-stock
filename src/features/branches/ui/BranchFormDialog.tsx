"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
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
import { MAIN_LOCATION_ID } from "@/entities/location";
import { useManagers } from "@/entities/person";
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
import { PersonFormDialog } from "@/features/people";
import { Combobox } from "@/shared/ui/combobox";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

type BranchFormDialogProps = {
  workspaceId: string;
  /** Sin `branch` es alta; con `branch`, edición. */
  branch?: Branch;
  trigger: React.ReactNode;
};

/**
 * Alta o edición de un punto: nombre, encargado (del Directorio, nunca a mano: Ajustes 3), teléfono
 * y modo de pago por defecto.
 */
export function BranchFormDialog({ workspaceId, branch, trigger }: BranchFormDialogProps) {
  const [open, setOpen] = useState(false);
  // El directorio sólo se lee con el diálogo abierto (encargados primero).
  const { managers } = useManagers(open ? workspaceId : null);
  const pickable = managers.filter((manager) => !manager.archivedAt);
  const [creatingManager, setCreatingManager] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<BranchInput>({
    resolver: zodResolver(branchInputSchema),
    defaultValues: {
      name: branch?.name ?? "",
      managerId: branch?.managerId ?? "",
      contactName: branch?.contactName ?? "",
      phone: branch?.phone ?? "",
      defaultPaymentMode: branch?.defaultPaymentMode ?? "consignment",
      defaultDiscountPct:
        branch?.defaultDiscountPct === null || branch?.defaultDiscountPct === undefined
          ? ""
          : String(branch.defaultDiscountPct),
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

  const managerId = useWatch({ control, name: "managerId" });

  /** El nombre se copia del directorio (nunca a mano) y el teléfono sólo si estaba vacío. */
  function pickManager(personId: string | null, person?: { name: string; phone: string | null }) {
    const picked = person ?? pickable.find((item) => item.id === personId);
    setValue("managerId", personId ?? "", { shouldDirty: true });
    setValue("contactName", picked?.name ?? "", { shouldDirty: true });
    if (picked?.phone && !getValues("phone").trim()) {
      setValue("phone", picked.phone, { shouldDirty: true });
    }
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
  }

  return (
    <>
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
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="branch-manager">Encargado</Label>
                <Combobox
                  id="branch-manager"
                  value={managerId || null}
                  onChange={pickManager}
                  noneLabel="Sin encargado"
                  placeholder="Elige del directorio"
                  searchPlaceholder="Nombre o teléfono"
                  emptyText="Nadie con eso en el directorio"
                  options={pickable.map((manager) => ({
                    value: manager.id,
                    label: manager.name,
                    description: manager.phone,
                    keywords: [manager.phone?.replace(/\D/g, "")],
                  }))}
                  create={{ label: "Nuevo encargado", onCreate: setCreatingManager }}
                />
                {!managerId && branch?.contactName ? (
                  <p className="text-xs text-muted-foreground">
                    Escrito a mano: “{branch.contactName}”. Elígelo del directorio para que sus
                    datos no se desfasen.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Sale del directorio; si no está, dalo de alta aquí mismo.
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="branch-phone">Teléfono del punto</Label>
                <Input
                  id="branch-phone"
                  type="tel"
                  inputMode="tel"
                  className="font-mono"
                  {...register("phone")}
                />
                <p className="text-xs text-muted-foreground">
                  Al elegir encargado se llena con el suyo si está vacío.
                </p>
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
              <Label htmlFor="branch-discount">Descuento al punto (%)</Label>
              <Input
                id="branch-discount"
                inputMode="numeric"
                className="font-mono"
                placeholder="Ej. 15"
                aria-invalid={!!errors.defaultDiscountPct}
                {...register("defaultDiscountPct")}
              />
              {errors.defaultDiscountPct ? (
                <p className="text-xs text-destructive">{errors.defaultDiscountPct.message}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Cuánto menos que el precio de tu bodega le das a este punto. Al asignar se aplica
                  a todo y ves si aún te deja ganancia.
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
      {creatingManager !== null && (
        <PersonFormDialog
          workspaceId={workspaceId}
          locations={[{ id: MAIN_LOCATION_ID, name: "Bodega principal" }]}
          defaultName={creatingManager}
          defaultRoles={["manager"]}
          open
          onOpenChange={(next) => {
            if (!next) setCreatingManager(null);
          }}
          onCreated={(personId, input) =>
            pickManager(personId, { name: input.name.trim(), phone: input.phone.trim() || null })
          }
        />
      )}
    </>
  );
}
