"use client";

import { useState } from "react";
import { customerDiscountLabel, type Customer } from "@/entities/customer";
import { Combobox } from "@/shared/ui/combobox";
import { Label } from "@/shared/ui/label";
import { CustomerFormDialog } from "./CustomerFormDialog";

/**
 * Cliente de una venta o cotización (de esa ubicación), con búsqueda y alta en el momento
 * (Ajustes 3): "Nuevo cliente" abre el formulario con lo que se escribió y lo deja elegido.
 * `allowNone`: mostrador (opcional). Si el cliente tiene descuento acordado lo recuerda debajo;
 * aplicarlo lo decide quien vende.
 */
export function CustomerPicker({
  workspaceId,
  locationId,
  locationName,
  customers,
  value,
  onChange,
  allowNone = true,
  id = "sale-customer",
  hideDiscount = false,
}: {
  workspaceId: string;
  locationId: string;
  locationName: string | null;
  customers: Customer[];
  value: string | null;
  onChange: (customerId: string | null) => void;
  allowNone?: boolean;
  id?: string;
  /** La cotización lo enseña con su botón "Aplicar descuento" (Ajustes 8): aquí sobra. */
  hideDiscount?: boolean;
}) {
  const [creating, setCreating] = useState<string | null>(null);
  const active = customers.filter((customer) => !customer.archivedAt);
  const selected = customers.find((customer) => customer.id === value) ?? null;
  const discount = selected ? customerDiscountLabel(selected) : null;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>Cliente{allowNone ? " (opcional)" : ""}</Label>
      <Combobox
        id={id}
        value={value}
        onChange={onChange}
        noneLabel={allowNone ? "Mostrador (sin cliente)" : undefined}
        placeholder={active.length ? "Elige el cliente" : "Sin clientes aquí todavía"}
        searchPlaceholder="Nombre o teléfono"
        emptyText="Ningún cliente con eso"
        options={active.map((customer) => ({
          value: customer.id,
          label: customer.name,
          description: [customer.phone, customerDiscountLabel(customer)]
            .filter(Boolean)
            .join(" · "),
          keywords: [customer.phone?.replace(/\D/g, ""), customer.email],
        }))}
        create={{ label: "Nuevo cliente", onCreate: setCreating }}
      />
      {discount && !hideDiscount && (
        <p className="text-xs text-primary-text">
          Tiene descuento acordado: <span className="font-mono">{discount}</span>. Aplícalo si
          corresponde.
        </p>
      )}
      {creating !== null && (
        <CustomerFormDialog
          workspaceId={workspaceId}
          locationId={locationId}
          locationName={locationName}
          open
          onOpenChange={(open) => {
            if (!open) setCreating(null);
          }}
          defaultName={creating}
          onCreated={onChange}
        />
      )}
    </div>
  );
}
