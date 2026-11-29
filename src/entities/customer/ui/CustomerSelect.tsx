"use client";

import { Label } from "@/shared/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { customerDiscountLabel, type Customer } from "../model/schema";

const NO_CUSTOMER = "__none__";

/**
 * Cliente de una venta o cotización (de esa ubicación). `allowNone`: mostrador (opcional). Si el
 * cliente tiene descuento acordado lo recuerda debajo; aplicarlo lo decide quien vende.
 */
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
  const selected = customers.find((customer) => customer.id === value) ?? null;
  const discount = selected ? customerDiscountLabel(selected) : null;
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
      {discount && (
        <p className="text-xs text-primary-text">
          Tiene descuento acordado: <span className="font-mono">{discount}</span>. Aplícalo si
          corresponde.
        </p>
      )}
    </div>
  );
}
