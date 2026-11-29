"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  CONTACT_ROLE_LABELS,
  CONTACT_ROLES,
  contactInputSchema,
  createContact,
  updateContact,
  type Contact,
  type ContactInput,
} from "@/entities/contact";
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
import { Textarea } from "@/shared/ui/textarea";

type ContactFormDialogProps = {
  workspaceId: string;
  contact?: Contact;
  trigger: React.ReactNode;
  /** Avisa el id del contacto recién creado (para elegirlo al momento, p. ej. como encargado). */
  onCreated?: (contactId: string, input: ContactInput) => void;
};

/** Alta o edición de un contacto del Directorio (encargado, socio u otra persona). */
export function ContactFormDialog({
  workspaceId,
  contact,
  trigger,
  onCreated,
}: ContactFormDialogProps) {
  const [open, setOpen] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactInput>({
    resolver: zodResolver(contactInputSchema),
    defaultValues: {
      name: contact?.name ?? "",
      role: contact?.role ?? "manager",
      phone: contact?.phone ?? "",
      email: contact?.email ?? "",
      address: contact?.address ?? "",
      notes: contact?.notes ?? "",
    },
  });

  async function onSubmit(values: ContactInput) {
    try {
      if (contact) {
        await updateContact(workspaceId, contact.id, values);
        toast.success("Contacto actualizado");
      } else {
        const contactId = await createContact(workspaceId, values);
        toast.success("Contacto creado");
        reset();
        onCreated?.(contactId, values);
      }
      setOpen(false);
    } catch (error) {
      logger.firestoreError("ContactFormDialog.onSubmit", error, {
        path: `workspaces/${workspaceId}/contacts`,
      });
      toast.error("No se pudo guardar el contacto");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{contact ? "Editar contacto" : "Nuevo contacto"}</DialogTitle>
          <DialogDescription>
            Gente con quien tratas que no es cliente ni proveedor: el encargado de un punto, un
            socio, alguien de confianza.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="contact-name">Nombre</Label>
              <Input
                id="contact-name"
                placeholder="Nombre y apellido"
                aria-invalid={Boolean(errors.name)}
                {...register("name")}
              />
              {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="contact-role">Es</Label>
              <Controller
                control={control}
                name="role"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="contact-role" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CONTACT_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {CONTACT_ROLE_LABELS[role]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="contact-phone">Teléfono</Label>
              <Input
                id="contact-phone"
                type="tel"
                inputMode="tel"
                className="font-mono"
                {...register("phone")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="contact-email">Correo</Label>
              <Input
                id="contact-email"
                type="email"
                aria-invalid={Boolean(errors.email)}
                {...register("email")}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="contact-address">Dirección</Label>
            <Input
              id="contact-address"
              placeholder="Calle, número, colonia, ciudad"
              aria-invalid={Boolean(errors.address)}
              {...register("address")}
            />
            {errors.address && <p className="text-xs text-destructive">{errors.address.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="contact-notes">Notas</Label>
            <Textarea id="contact-notes" rows={3} {...register("notes")} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {contact ? "Guardar" : "Crear contacto"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
