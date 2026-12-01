"use client";

import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { methodTakesReference, PAYMENT_REFERENCE_MAX, type PaymentMethod } from "../model/schema";

/**
 * Referencia opcional de un cobro (Fase 17, D-17.8): el folio de la terminal o la operación del
 * banco, para cruzar después. En efectivo no aparece.
 */
export function PaymentReferenceField({
  method,
  value,
  onChange,
  id = "payment-reference",
}: {
  method: PaymentMethod;
  value: string;
  onChange: (value: string) => void;
  id?: string;
}) {
  if (!methodTakesReference(method)) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Referencia (opcional)</Label>
      <Input
        id={id}
        className="font-mono"
        maxLength={PAYMENT_REFERENCE_MAX}
        autoComplete="off"
        placeholder="Folio u operación"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        El folio de la terminal o la operación del banco, para cruzarlo después.
      </p>
    </div>
  );
}
