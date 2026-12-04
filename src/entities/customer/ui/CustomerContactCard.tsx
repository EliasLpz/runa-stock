"use client";

import type { ReactNode } from "react";
import { Mail, Phone, User } from "lucide-react";
import { AddressLink } from "@/shared/ui/address-link";
import type { Customer } from "../model/schema";
import { customerDiscountLabel, hasCustomerDiscount } from "../model/schema";

/**
 * Datos del cliente en el detalle de una venta o una cotización (Ajustes 8, "Datos de contacto"
 * del detalle del pedido en Runa Forge): nombre, teléfono, correo, dirección con su mapa y el
 * botón para escribirle por WhatsApp con un saludo que ya nombra el folio (lo pone quien la usa:
 * desde la Fase 20 es el botón único con el texto de la ubicación).
 *
 * `customer` es el vínculo vivo de la ubicación; si quien mira no lo puede leer, va `null` y la
 * tarjeta se arma con lo que el documento congeló (`fallback`).
 */
export function CustomerContactCard({
  customer,
  fallback,
  contact,
}: {
  customer: Customer | null;
  fallback: { name: string | null; phone: string | null };
  /** El botón de WhatsApp, con el nombre de pila y el teléfono que se ven en la tarjeta. */
  contact: (firstName: string, phone: string) => ReactNode;
}) {
  const name = customer?.name ?? fallback.name;
  const phone = customer?.phone ?? fallback.phone;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 text-sm">
      <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
        <User className="size-4 text-primary-text" aria-hidden />
        Cliente
      </h2>
      {!name ? (
        <p className="text-muted-foreground">Mostrador, sin cliente.</p>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <span className="font-medium text-foreground">{name}</span>
            {phone && (
              <a
                href={`tel:${phone}`}
                className="inline-flex w-fit items-center gap-1.5 font-mono text-muted-foreground hover:underline"
              >
                <Phone className="size-3.5" aria-hidden />
                {phone}
              </a>
            )}
            {customer?.email && (
              <a
                href={`mailto:${customer.email}`}
                className="inline-flex w-fit items-center gap-1.5 text-muted-foreground hover:underline"
              >
                <Mail className="size-3.5" aria-hidden />
                {customer.email}
              </a>
            )}
            {(customer?.address || customer?.location) && (
              <AddressLink
                address={customer.address}
                location={customer.location}
                className="text-muted-foreground"
              />
            )}
            {customer && hasCustomerDiscount(customer) && (
              <span className="text-xs text-muted-foreground">
                Descuento acordado:{" "}
                <span className="text-foreground">{customerDiscountLabel(customer)}</span>
              </span>
            )}
            {customer?.notes && (
              <p className="mt-1 rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs whitespace-pre-line text-muted-foreground">
                {customer.notes}
              </p>
            )}
          </div>
          {phone ? (
            contact(name.split(" ")[0] ?? name, phone)
          ) : (
            <p className="text-xs text-muted-foreground">Sin teléfono para escribirle.</p>
          )}
        </>
      )}
    </section>
  );
}
