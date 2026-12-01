"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, Save, TriangleAlert } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import {
  CLABE_LENGTH,
  isValidClabe,
  normalizeDigits,
  PAYMENT_INSTRUCTIONS_MAX,
  paymentDetailsInputSchema,
  type PaymentDetails,
  type PaymentDetailsFormInput,
  type PaymentDetailsInput,
} from "@/entities/payment-details";
import { useNetworkStatus } from "@/shared/hooks/useNetworkStatus";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import { savePaymentDetails } from "../api/payment-details";

function defaults(details: PaymentDetails | null): PaymentDetailsFormInput {
  return {
    enabled: details?.enabled ?? false,
    holder: details?.holder ?? "",
    bank: details?.bank ?? "",
    clabe: details?.clabe ?? "",
    cardNumber: details?.cardNumber ?? "",
    payLinkUrl: details?.payLinkUrl ?? "",
    instructions: details?.instructions ?? "",
  };
}

/** Estado de la CLABE mientras se escribe (D-17.5): cuántos dígitos van y si el verificador cuadra. */
function ClabeHint({ value }: { value: string }) {
  const digits = normalizeDigits(value);
  if (!digits) {
    return (
      <p className="text-xs text-muted-foreground">
        Revisa la CLABE: un dígito mal y el dinero se va a otra cuenta.
      </p>
    );
  }
  if (digits.length !== CLABE_LENGTH || !/^\d+$/.test(digits)) {
    return (
      <p className="font-mono text-xs text-muted-foreground">
        {digits.length}/{CLABE_LENGTH} dígitos
      </p>
    );
  }
  const valid = isValidClabe(digits);
  return (
    <p
      className={cn(
        "flex items-center gap-1 text-xs",
        valid ? "text-primary-text" : "text-destructive",
      )}
    >
      {valid ? (
        <CheckCircle2 className="size-3.5" aria-hidden />
      ) : (
        <TriangleAlert className="size-3.5" aria-hidden />
      )}
      {valid
        ? "CLABE válida. Aun así, compárala con tu estado de cuenta."
        : "El dígito verificador no cuadra: revisa la CLABE."}
    </p>
  );
}

/**
 * Datos de pago de la ubicación (Fase 17). Los guarda el servidor (`/api/payment-details`), que
 * revisa otra vez la CLABE y deja el "sí/no" que ve el dueño. Con el interruptor apagado se
 * conservan pero el cliente no los ve.
 */
export function PaymentDetailsForm({
  workspaceId,
  locationId,
  details,
}: {
  workspaceId: string;
  locationId: string;
  details: PaymentDetails | null;
}) {
  const { isOffline } = useNetworkStatus();
  const {
    register,
    control,
    handleSubmit,
    getValues,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<PaymentDetailsFormInput, unknown, PaymentDetailsInput>({
    resolver: zodResolver(paymentDetailsInputSchema),
    defaultValues: defaults(details),
  });
  const clabe = useWatch({ control, name: "clabe" });
  const instructions = useWatch({ control, name: "instructions" });

  async function save() {
    const values = getValues();
    try {
      await savePaymentDetails(workspaceId, locationId, values);
      reset(values);
      toast.success(values.enabled ? "Datos de pago publicados" : "Datos de pago guardados");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron guardar los datos");
    }
  }

  return (
    <form
      onSubmit={handleSubmit(save)}
      className="flex flex-col gap-5 rounded-xl border border-border bg-card p-4"
      noValidate
    >
      <Controller
        control={control}
        name="enabled"
        render={({ field }) => (
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Label htmlFor="payment-enabled">Mostrar al cliente</Label>
              <p className="text-xs text-muted-foreground">
                Encendido, el cliente ve estos datos en el seguimiento de su ticket cuando ya lo
                pasaste a venta o cotización y tiene saldo.
              </p>
            </div>
            <Switch id="payment-enabled" checked={field.value} onCheckedChange={field.onChange} />
          </div>
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="payment-holder" label="Beneficiario" error={errors.holder?.message}>
          <Input
            id="payment-holder"
            placeholder="A nombre de quién está la cuenta"
            autoComplete="off"
            aria-invalid={Boolean(errors.holder)}
            {...register("holder")}
          />
        </Field>
        <Field id="payment-bank" label="Banco" error={errors.bank?.message}>
          <Input
            id="payment-bank"
            placeholder="BBVA, Banorte, Nu…"
            autoComplete="off"
            aria-invalid={Boolean(errors.bank)}
            {...register("bank")}
          />
        </Field>
        <Field id="payment-clabe" label="CLABE" error={errors.clabe?.message}>
          <Input
            id="payment-clabe"
            inputMode="numeric"
            autoComplete="off"
            className="font-mono"
            placeholder="18 dígitos"
            maxLength={24}
            aria-invalid={Boolean(errors.clabe)}
            {...register("clabe")}
          />
          {!errors.clabe && <ClabeHint value={clabe ?? ""} />}
        </Field>
        <Field
          id="payment-card"
          label="Tarjeta (opcional)"
          hint="Para depósito en tienda de conveniencia."
          error={errors.cardNumber?.message}
        >
          <Input
            id="payment-card"
            inputMode="numeric"
            autoComplete="off"
            className="font-mono"
            placeholder="16 dígitos"
            maxLength={23}
            aria-invalid={Boolean(errors.cardNumber)}
            {...register("cardNumber")}
          />
        </Field>
        <Field
          id="payment-link"
          label="Link de pago (opcional)"
          hint="El tuyo, de tu banco o de tu terminal. Sólo https://."
          error={errors.payLinkUrl?.message}
          className="sm:col-span-2"
        >
          <Input
            id="payment-link"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://"
            aria-invalid={Boolean(errors.payLinkUrl)}
            {...register("payLinkUrl")}
          />
        </Field>
        <Field
          id="payment-instructions"
          label="Instrucciones (opcional)"
          error={errors.instructions?.message}
          className="sm:col-span-2"
        >
          <Textarea
            id="payment-instructions"
            rows={3}
            maxLength={PAYMENT_INSTRUCTIONS_MAX}
            placeholder="Manda tu comprobante por WhatsApp para preparar tu pedido."
            aria-invalid={Boolean(errors.instructions)}
            {...register("instructions")}
          />
          <p className="text-right font-mono text-xs text-muted-foreground">
            {(instructions ?? "").length}/{PAYMENT_INSTRUCTIONS_MAX}
          </p>
        </Field>
      </div>

      {details?.updatedAt ? (
        <p className="text-xs text-muted-foreground">
          Última edición
          {details.updatedByName ? ` de ${details.updatedByName}` : ""}:{" "}
          {new Date(details.updatedAt).toLocaleString("es-MX", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </p>
      ) : null}

      <Button type="submit" className="self-start" disabled={isSubmitting || !isDirty || isOffline}>
        {isSubmitting ? <Loader2 className="animate-spin" /> : <Save />}
        Guardar
      </Button>
    </form>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
