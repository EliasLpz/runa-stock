"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  createCustomer,
  customerInputSchema,
  makeCustomer,
  updateCustomer,
  type Customer,
  type CustomerInput,
} from "@/entities/customer";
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
import { Textarea } from "@/shared/ui/textarea";

type CustomerFormDialogProps = {
  workspaceId: string;
  /** Ubicación de alta (la activa). En edición no cambia. */
  locationId: string;
  locationName: string | null;
  customer?: Customer;
  /** Sin `trigger`, el diálogo se abre desde fuera con `open`/`onOpenChange`. */
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Nombre con que nace (lo que se buscó en el selector). */
  defaultName?: string;
  /** Avisa el id del cliente recién creado (para elegirlo al momento). */
  onCreated?: (customerId: string) => void;
};

/** Alta o edición de un cliente de la ubicación activa. */
export function CustomerFormDialog({
  workspaceId,
  locationId,
  locationName,
  customer,
  trigger,
  open: controlledOpen,
  onOpenChange,
  defaultName = "",
  onCreated,
}: CustomerFormDialogProps) {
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
  } = useForm<CustomerInput>({
    resolver: zodResolver(customerInputSchema),
    defaultValues: initial(),
  });
  const addressText = useWatch({ control, name: "address" });

  function initial(person: Person | null = null): CustomerInput {
    if (person) {
      return {
        name: person.name,
        phone: person.phone ?? "",
        email: person.email ?? "",
        address: person.address ?? "",
        location: person.location,
        discountPct: person.discountPct ? String(person.discountPct) : "",
        discountReason: person.discountReason ?? "",
        notes: person.notes ?? "",
      };
    }
    return {
      name: customer?.name ?? defaultName,
      phone: customer?.phone ?? "",
      email: customer?.email ?? "",
      address: customer?.address ?? "",
      location: customer?.location ?? null,
      discountPct: customer?.discountPct ? String(customer.discountPct) : "",
      discountReason: customer?.discountReason ?? "",
      notes: customer?.notes ?? "",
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

  async function onSubmit(values: CustomerInput) {
    try {
      if (customer) {
        await updateCustomer(workspaceId, customer.id, values);
        toast.success("Cliente actualizado");
      } else if (fromPerson) {
        await makeCustomer(workspaceId, fromPerson.id, locationId, values);
        toast.success(`${values.name.trim()} ahora también es cliente`);
        onCreated?.(fromPerson.id);
      } else {
        const customerId = await createCustomer(workspaceId, locationId, values, uid);
        toast.success("Cliente creado");
        onCreated?.(customerId);
      }
      setOpen(false);
    } catch (error) {
      logger.firestoreError("CustomerFormDialog.onSubmit", error, {
        path: `workspaces/${workspaceId}/people`,
      });
      toast.error("No se pudo guardar el cliente");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{customer ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          <DialogDescription>
            {customer
              ? "Los datos de contacto del cliente."
              : `Queda registrado en ${locationName ?? "esta ubicación"}.`}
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
          {!customer && (
            <DirectoryPersonPicker
              workspaceId={canUseDirectory && open ? workspaceId : null}
              role="customer"
              value={fromPerson}
              onChange={choosePerson}
              id="customer-from-directory"
            />
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-name">Nombre</Label>
            <Input id="customer-name" aria-invalid={Boolean(errors.name)} {...register("name")} />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="customer-phone">Teléfono</Label>
              <Input
                id="customer-phone"
                type="tel"
                inputMode="tel"
                className="font-mono"
                {...register("phone")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="customer-email">Correo (opcional)</Label>
              <Input
                id="customer-email"
                type="email"
                aria-invalid={Boolean(errors.email)}
                {...register("email")}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-address">Dirección (opcional)</Label>
            <Input
              id="customer-address"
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
          <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-medium text-foreground">Descuento acordado</legend>
            <p className="text-xs text-muted-foreground">
              Opcional. Se te recuerda al venderle o cotizarle; tú decides si lo aplicas.
            </p>
            <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="customer-discount">Porcentaje</Label>
                <div className="relative">
                  <Input
                    id="customer-discount"
                    inputMode="numeric"
                    placeholder="0"
                    className="pr-7 font-mono"
                    aria-invalid={Boolean(errors.discountPct)}
                    {...register("discountPct")}
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
                    %
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="customer-discount-reason">Motivo</Label>
                <Input
                  id="customer-discount-reason"
                  placeholder="Cliente frecuente, familia…"
                  {...register("discountReason")}
                />
              </div>
            </div>
            {errors.discountPct && (
              <p className="text-xs text-destructive">{errors.discountPct.message}</p>
            )}
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-notes">Notas</Label>
            <Textarea id="customer-notes" rows={3} {...register("notes")} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {customer ? "Guardar" : fromPerson ? "Hacerlo cliente" : "Crear cliente"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
