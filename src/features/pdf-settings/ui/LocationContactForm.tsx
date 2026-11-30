"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  pdfLocationContactInputSchema,
  saveLocationContact,
  type PdfLocationContact,
  type PdfLocationContactInput,
  type PdfSettings,
} from "@/entities/pdf-settings";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

type FieldKey = keyof PdfLocationContactInput;

const FIELDS: Array<{
  key: FieldKey;
  label: string;
  type?: "tel" | "email";
  mono?: boolean;
}> = [
  { key: "businessName", label: "Nombre del negocio" },
  { key: "phone", label: "Teléfono o WhatsApp", type: "tel", mono: true },
  { key: "email", label: "Correo", type: "email" },
  { key: "address", label: "Dirección" },
];

/**
 * Datos de contacto del punto (1.1.6). Cada campo vacío se toma de la bodega: el placeholder dice
 * cuál. Con `readOnly` (el dueño y el admin de la principal) sólo se ven: los llena el admin del
 * punto.
 */
export function LocationContactForm({
  workspaceId,
  locationId,
  contact,
  base,
  actorName,
  readOnly,
}: {
  workspaceId: string;
  locationId: string;
  contact: PdfLocationContact | null;
  /** Los de la bodega (`pdfSettings/main`), lo que sale cuando el punto deja un campo vacío. */
  base: Pick<PdfSettings, "businessName" | "phone" | "email" | "address">;
  actorName: string | null;
  readOnly: boolean;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<PdfLocationContactInput>({
    resolver: zodResolver(pdfLocationContactInputSchema),
    defaultValues: {
      businessName: contact?.businessName ?? "",
      phone: contact?.phone ?? "",
      email: contact?.email ?? "",
      address: contact?.address ?? "",
    },
  });

  async function save(values: PdfLocationContactInput) {
    try {
      await saveLocationContact(workspaceId, locationId, values, actorName);
      reset(values);
      toast.success("Datos del punto guardados");
    } catch {
      toast.error("No se pudieron guardar los datos del punto");
    }
  }

  return (
    <form
      onSubmit={handleSubmit(save)}
      className="flex flex-col gap-5 rounded-xl border border-border bg-card p-4"
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((field) => {
          const id = `contact-${field.key}`;
          const fallback = base[field.key];
          const error = errors[field.key]?.message;
          return (
            <div key={field.key} className="flex flex-col gap-1.5">
              <Label htmlFor={id}>{field.label}</Label>
              <Input
                id={id}
                type={field.type ?? "text"}
                inputMode={field.type === "tel" ? "tel" : undefined}
                className={field.mono ? "font-mono" : undefined}
                placeholder={fallback ? `De la bodega: ${fallback}` : "Vacío: no sale"}
                readOnly={readOnly}
                aria-invalid={Boolean(error)}
                {...register(field.key)}
              />
              {error ? <p className="text-xs text-destructive">{error}</p> : null}
            </div>
          );
        })}
      </div>
      {contact?.updatedAt ? (
        <p className="text-xs text-muted-foreground">
          Última edición
          {contact.updatedByName ? ` de ${contact.updatedByName}` : ""}:{" "}
          {new Date(contact.updatedAt).toLocaleString("es-MX", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </p>
      ) : null}
      {!readOnly && (
        <Button type="submit" className="self-start" disabled={isSubmitting || !isDirty}>
          {isSubmitting ? <Loader2 className="animate-spin" /> : <Save />}
          Guardar
        </Button>
      )}
    </form>
  );
}
