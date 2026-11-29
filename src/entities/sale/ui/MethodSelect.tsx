"use client";

import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type PaymentMethod } from "../model/schema";

/** Método de pago de un cobro o abono. */
export function MethodSelect({
  value,
  onChange,
  id = "sale-method",
}: {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
  id?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Método</Label>
      <Select value={value} onValueChange={(next) => onChange(next as PaymentMethod)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PAYMENT_METHODS.map((method) => (
            <SelectItem key={method} value={method}>
              {PAYMENT_METHOD_LABELS[method]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
