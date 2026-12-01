"use client";

import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import {
  MANUAL_PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  type ManualPaymentMethod,
} from "../model/schema";

/** Método de pago de un cobro o abono hecho a mano (el "En línea" sólo lo pone el servidor). */
export function MethodSelect({
  value,
  onChange,
  id = "sale-method",
}: {
  value: ManualPaymentMethod;
  onChange: (method: ManualPaymentMethod) => void;
  id?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Método</Label>
      <Select value={value} onValueChange={(next) => onChange(next as ManualPaymentMethod)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MANUAL_PAYMENT_METHODS.map((method) => (
            <SelectItem key={method} value={method}>
              {PAYMENT_METHOD_LABELS[method]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
