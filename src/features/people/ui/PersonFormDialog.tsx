"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  basePersonDoc,
  createPerson,
  PERSON_ROLE_LABELS,
  PERSON_ROLES,
  personInputSchema,
  SUPPLIER_TYPE_LABELS,
  SUPPLIER_TYPES,
  toPersonInput,
  updatePerson,
  type Person,
  type PersonInput,
  type PersonRole,
} from "@/entities/person";
import { syncCustomerLinks } from "@/entities/customer";
import { useCurrentUserId } from "@/entities/session";
import { logger } from "@/shared/lib/logger";
import { cn } from "@/shared/lib/utils";
import { AddressMapField } from "@/shared/ui/address-map-field";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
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
import { Textarea } from "@/shared/ui/textarea";

const ROLE_HINTS: Record<PersonRole, string> = {
  customer: "Le vendes o le cotizas.",
  supplier: "Le compras mercancía o le mandas a reparar.",
  manager: "Atiende un punto.",
  partner: "Socio del negocio.",
};

type PersonFormDialogProps = {
  workspaceId: string;
  person?: Person;
  /** Ubicaciones donde puede quedar un cliente (la principal y los puntos). */
  locations: Array<{ id: string; name: string }>;
  /** Sin `trigger`, el diálogo se abre desde fuera con `open`/`onOpenChange`. */
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Nombre con que nace (lo que se buscó en el selector). */
  defaultName?: string;
  /** Papeles con que nace una ficha nueva (p. ej. encargado, al darla de alta desde un punto). */
  defaultRoles?: PersonRole[];
  /** Avisa el id de la ficha recién creada (para elegirla al momento). */
  onCreated?: (personId: string, input: PersonInput) => void;
};

/**
 * Alta o edición de una ficha del Directorio con todos sus papeles (Ajustes 3): la misma persona
 * puede ser cliente, proveedor, encargado y socio. Lo usa el admin de la bodega principal.
 */
export function PersonFormDialog({
  workspaceId,
  person,
  locations,
  trigger,
  open: controlledOpen,
  onOpenChange,
  defaultName = "",
  defaultRoles = [],
  onCreated,
}: PersonFormDialogProps) {
  const uid = useCurrentUserId();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlledOpen ?? ownOpen;
  const initial = () =>
    toPersonInput(person ?? null, {
      name: defaultName,
      ...(Object.fromEntries(defaultRoles.map((role) => [role, true])) as Partial<PersonInput>),
    });
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PersonInput>({
    resolver: zodResolver(personInputSchema),
    defaultValues: initial(),
  });
  const [isCustomer, isSupplier, addressText] = useWatch({
    control,
    name: ["customer", "supplier", "address"],
  });

  function changeOpen(next: boolean) {
    if (next) reset(initial());
    setOwnOpen(next);
    onOpenChange?.(next);
  }

  /** Los vínculos de cliente siguen a la lista de ubicaciones (y al nombre). */
  async function syncLinks(personId: string, values: PersonInput, before: string[]) {
    const locationIds = values.customer ? values.customerLocationIds : [];
    if (locationIds.length === 0 && before.length === 0) return;
    const doc = basePersonDoc(values);
    await syncCustomerLinks(
      workspaceId,
      personId,
      { ...doc, customerLocationIds: locationIds },
      uid,
    );
  }

  async function onSubmit(values: PersonInput) {
    try {
      if (person) {
        await updatePerson(workspaceId, person.id, values);
        await syncLinks(person.id, values, person.customerLocationIds);
        toast.success("Ficha actualizada");
      } else {
        const personId = await createPerson(workspaceId, values, uid);
        await syncLinks(personId, values, []);
        toast.success("Ficha creada");
        onCreated?.(personId, values);
      }
      changeOpen(false);
    } catch (error) {
      logger.firestoreError("PersonFormDialog.onSubmit", error, {
        path: `workspaces/${workspaceId}/people`,
      });
      toast.error("No se pudo guardar la ficha");
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="sm:max-w-lg">
        <form
          // Puede abrirse desde otro formulario (alta en el momento): el submit no debe subir.
          onSubmit={(event) => {
            event.stopPropagation();
            void handleSubmit(onSubmit)(event);
          }}
          className="contents"
          noValidate
        >
          <DialogHeader>
            <DialogTitle>{person ? "Editar ficha" : "Nueva persona o negocio"}</DialogTitle>
            <DialogDescription>
              Una sola ficha aunque tenga varios papeles: marca todos los que le toquen.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="person-name">Nombre</Label>
              <Input
                id="person-name"
                placeholder="Nombre y apellido, o el del negocio"
                aria-invalid={Boolean(errors.name)}
                {...register("name")}
              />
              {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-sm font-medium text-foreground">Es</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {PERSON_ROLES.map((role) => (
                  <Controller
                    key={role}
                    control={control}
                    name={role}
                    render={({ field }) => (
                      <label
                        className={cn(
                          "flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-2.5 transition-colors",
                          field.value && "border-primary bg-primary/5",
                        )}
                      >
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={(checked) => field.onChange(checked === true)}
                          className="mt-0.5"
                        />
                        <span className="flex flex-col gap-0.5">
                          <span className="text-sm font-medium text-foreground">
                            {PERSON_ROLE_LABELS[role]}
                          </span>
                          <span className="text-xs text-muted-foreground">{ROLE_HINTS[role]}</span>
                        </span>
                      </label>
                    )}
                  />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Sin marcar nada queda como contacto.</p>
            </fieldset>

            {isCustomer && (
              <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
                <p className="text-sm font-medium text-foreground">Como cliente</p>
                <Controller
                  control={control}
                  name="customerLocationIds"
                  render={({ field }) => (
                    <fieldset className="flex flex-col gap-2">
                      <legend className="mb-1 text-sm text-foreground">Compra en</legend>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {locations.map((location) => {
                          const checked = field.value.includes(location.id);
                          return (
                            <label
                              key={location.id}
                              className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 py-2 text-sm"
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(next) =>
                                  field.onChange(
                                    next === true
                                      ? [...field.value, location.id]
                                      : field.value.filter((id) => id !== location.id),
                                  )
                                }
                              />
                              {location.name}
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  )}
                />
                {errors.customerLocationIds && (
                  <p className="text-xs text-destructive">{errors.customerLocationIds.message}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Cada lugar lo ve sólo entre sus clientes y guarda sus propios datos, descuento y
                  notas. El nombre es el de esta ficha en todos.
                </p>
              </div>
            )}

            {isSupplier && (
              <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
                <p className="text-sm font-medium text-foreground">Como proveedor</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="person-supplier-type">Tipo</Label>
                    <Controller
                      control={control}
                      name="supplierType"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger id="person-supplier-type" className="w-full">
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
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="person-contact">Con quién tratas</Label>
                    <Input
                      id="person-contact"
                      placeholder="Si es un negocio"
                      {...register("contactPerson")}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="person-phone">Teléfono</Label>
                <Input
                  id="person-phone"
                  type="tel"
                  inputMode="tel"
                  className="font-mono"
                  {...register("phone")}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="person-email">Correo</Label>
                <Input
                  id="person-email"
                  type="email"
                  aria-invalid={Boolean(errors.email)}
                  {...register("email")}
                />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="person-address">Dirección</Label>
              <Input
                id="person-address"
                placeholder="Calle, número, colonia, ciudad"
                aria-invalid={Boolean(errors.address)}
                {...register("address")}
              />
              {errors.address && (
                <p className="text-xs text-destructive">{errors.address.message}</p>
              )}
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
              <Label htmlFor="person-notes">Notas</Label>
              <Textarea id="person-notes" rows={3} {...register("notes")} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {person ? "Guardar" : "Crear ficha"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
