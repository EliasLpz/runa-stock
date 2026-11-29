"use client";

import type { Customer } from "@/entities/customer";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS, type PaymentMethod } from "@/entities/sale";
import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";

const NO_CUSTOMER = "__none__";

/** Cliente de la venta (de esa ubicación). `allowNone` para la venta rápida (opcional). */
export function CustomerSelect({
  customers,
  value,
  onChange,
  allowNone = true,
  id = "sale-customer",
}: {
  customers: Customer[];
  value: string | null;
  onChange: (customerId: string | null) => void;
  allowNone?: boolean;
  id?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Cliente{allowNone ? " (opcional)" : ""}</Label>
      <Select
        value={value ?? (allowNone ? NO_CUSTOMER : undefined)}
        onValueChange={(next) => onChange(next === NO_CUSTOMER ? null : next)}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={customers.length ? "Elige el cliente" : "Sin clientes aquí"} />
        </SelectTrigger>
        <SelectContent>
          {allowNone && <SelectItem value={NO_CUSTOMER}>Mostrador (sin cliente)</SelectItem>}
          {customers.map((customer) => (
            <SelectItem key={customer.id} value={customer.id}>
              {customer.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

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
