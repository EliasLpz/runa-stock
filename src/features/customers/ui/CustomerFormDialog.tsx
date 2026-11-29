"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  createCustomer,
  customerInputSchema,
  updateCustomer,
  type Customer,
  type CustomerInput,
} from "@/entities/customer";
import { useCurrentUserId } from "@/entities/session";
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
import { Textarea } from "@/shared/ui/textarea";

type CustomerFormDialogProps = {
  workspaceId: string;
  /** Ubicación de alta (la activa). En edición no cambia. */
  locationId: string;
  locationName: string | null;
  customer?: Customer;
  trigger: React.ReactNode;
};

/** Alta o edición de un cliente de la ubicación activa. */
export function CustomerFormDialog({
  workspaceId,
  locationId,
  locationName,
  customer,
  trigger,
}: CustomerFormDialogProps) {
  const uid = useCurrentUserId();
  const [open, setOpen] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CustomerInput>({
    resolver: zodResolver(customerInputSchema),
    defaultValues: {
      name: customer?.name ?? "",
      phone: customer?.phone ?? "",
      email: customer?.email ?? "",
      notes: customer?.notes ?? "",
    },
  });

  async function onSubmit(values: CustomerInput) {
    try {
      if (customer) {
        await updateCustomer(workspaceId, customer.id, values);
        toast.success("Cliente actualizado");
      } else {
        await createCustomer(workspaceId, locationId, values, uid);
        toast.success("Cliente creado");
        reset();
      }
      setOpen(false);
    } catch (error) {
      logger.firestoreError("CustomerFormDialog.onSubmit", error, {
        path: `workspaces/${workspaceId}/customers`,
      });
      toast.error("No se pudo guardar el cliente");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{customer ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          <DialogDescription>
            {customer
              ? "Los datos de contacto del cliente."
              : `Queda registrado en ${locationName ?? "esta ubicación"}.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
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
            <Label htmlFor="customer-notes">Notas</Label>
            <Textarea id="customer-notes" rows={3} {...register("notes")} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {customer ? "Guardar" : "Crear cliente"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
