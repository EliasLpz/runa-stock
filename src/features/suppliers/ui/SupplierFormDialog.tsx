"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  createSupplier,
  makeSupplier,
  SUPPLIER_TYPE_LABELS,
  SUPPLIER_TYPES,
  supplierInputSchema,
  updateSupplier,
  type Supplier,
  type SupplierInput,
  type SupplierType,
} from "@/entities/supplier";
import { DirectoryPersonPicker, type Person } from "@/entities/person";
import { useCurrentUserId } from "@/entities/session";
import { useDirectoryAccess } from "@/entities/team";
import { logger } from "@/shared/lib/logger";
import { AddressMapField } from "@/shared/ui/address-map-field";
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
import { Textarea } from "@/shared/ui/textarea";

type SupplierFormDialogProps = {
  workspaceId: string;
  supplier?: Supplier;
  /** Sin `trigger`, el diálogo se abre desde fuera con `open`/`onOpenChange`. */
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Nombre y tipo con que nace (lo que se buscó en el selector; técnico al mandar a reparar). */
  defaultName?: string;
  defaultType?: SupplierType;
  /** Avisa el id del proveedor recién creado (para elegirlo al momento). */
  onCreated?: (supplierId: string) => void;
};

/** Alta o edición de un proveedor o técnico. */
export function SupplierFormDialog({
  workspaceId,
  supplier,
  trigger,
  open: controlledOpen,
  onOpenChange,
  defaultName = "",
  defaultType = "vendor",
  onCreated,
}: SupplierFormDialogProps) {
  const uid = useCurrentUserId();
  const { canUseDirectory } = useDirectoryAccess();
  const [ownOpen, setOwnOpen] = useState(false);
  // Ficha del Directorio a la que se le suma el papel (sólo en alta, sólo el admin de la principal).
  const [fromPerson, setFromPerson] = useState<Person | null>(null);
  const open = controlledOpen ?? ownOpen;
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SupplierInput>({
    resolver: zodResolver(supplierInputSchema),
    defaultValues: initial(),
  });
  const addressText = useWatch({ control, name: "address" });

  function initial(person: Person | null = null): SupplierInput {
    if (person) {
      return {
        name: person.name,
        type: person.supplierType ?? defaultType,
        contact: person.contactPerson ?? "",
        phone: person.phone ?? "",
        email: person.email ?? "",
        address: person.address ?? "",
        location: person.location,
        notes: person.notes ?? "",
      };
    }
    return {
      name: supplier?.name ?? defaultName,
      type: supplier?.type ?? defaultType,
      contact: supplier?.contact ?? "",
      phone: supplier?.phone ?? "",
      email: supplier?.email ?? "",
      address: supplier?.address ?? "",
      location: supplier?.location ?? null,
      notes: supplier?.notes ?? "",
    };
  }

  function choosePerson(person: Person | null) {
    setFromPerson(person);
    reset(initial(person));
  }

  function setOpen(next: boolean) {
    if (next) {
      setFromPerson(null);
      reset(initial());
    }
    setOwnOpen(next);
    onOpenChange?.(next);
  }

  async function onSubmit(values: SupplierInput) {
    try {
      if (supplier) {
        await updateSupplier(workspaceId, supplier.id, values);
        toast.success("Proveedor actualizado");
      } else if (fromPerson) {
        await makeSupplier(workspaceId, fromPerson.id, values);
        toast.success(`${values.name.trim()} ahora también es proveedor`);
        onCreated?.(fromPerson.id);
      } else {
        const supplierId = await createSupplier(workspaceId, values, uid);
        toast.success("Proveedor creado");
        onCreated?.(supplierId);
      }
      setOpen(false);
    } catch (error) {
      logger.firestoreError("SupplierFormDialog.onSubmit", error, {
        path: `workspaces/${workspaceId}/people`,
      });
      toast.error("No se pudo guardar el proveedor");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{supplier ? "Editar proveedor" : "Nuevo proveedor"}</DialogTitle>
          <DialogDescription>
            A quien le compras o el técnico al que mandas a reparar.
          </DialogDescription>
        </DialogHeader>
        <form
          // Puede abrirse desde otro formulario (alta en el momento): el submit no debe subir.
          onSubmit={(event) => {
            event.stopPropagation();
            void handleSubmit(onSubmit)(event);
          }}
          className="flex flex-col gap-4"
          noValidate
        >
          {!supplier && (
            <DirectoryPersonPicker
              workspaceId={canUseDirectory && open ? workspaceId : null}
              role="supplier"
              value={fromPerson}
              onChange={choosePerson}
              id="supplier-from-directory"
            />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="supplier-name">Nombre</Label>
              <Input
                id="supplier-name"
                placeholder="Nombre del proveedor"
                // Elegida del Directorio, el nombre es el de la ficha: es la relación, no se edita.
                readOnly={Boolean(fromPerson)}
                className={fromPerson ? "bg-muted text-muted-foreground" : undefined}
                aria-invalid={Boolean(errors.name)}
                {...register("name")}
              />
              {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="supplier-type">Tipo</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="supplier-type" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SUPPLIER_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {SUPPLIER_TYPE_LABELS[type]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="supplier-contact">Persona de contacto (opcional)</Label>
            <Input id="supplier-contact" placeholder="Con quién hablas" {...register("contact")} />
            {errors.contact && <p className="text-xs text-destructive">{errors.contact.message}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="supplier-phone">Teléfono</Label>
              <Input
                id="supplier-phone"
                type="tel"
                inputMode="tel"
                className="font-mono"
                {...register("phone")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="supplier-email">Correo</Label>
              <Input
                id="supplier-email"
                type="email"
                aria-invalid={Boolean(errors.email)}
                {...register("email")}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="supplier-address">Dirección</Label>
            <Input
              id="supplier-address"
              placeholder="Calle, número, colonia, ciudad"
              aria-invalid={Boolean(errors.address)}
              {...register("address")}
            />
            {errors.address && <p className="text-xs text-destructive">{errors.address.message}</p>}
          </div>
          <Controller
            control={control}
            name="location"
            render={({ field }) => (
              <AddressMapField
                value={field.value}
                onChange={field.onChange}
                addressHint={addressText}
              />
            )}
          />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="supplier-notes">Notas</Label>
            <Textarea id="supplier-notes" rows={3} {...register("notes")} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {supplier ? "Guardar" : fromPerson ? "Hacerlo proveedor" : "Crear proveedor"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
