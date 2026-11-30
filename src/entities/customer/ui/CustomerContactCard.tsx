"use client";

import { Mail, MessageCircle, Phone, User } from "lucide-react";
import { buildWhatsAppLink } from "@/shared/lib/whatsapp";
import { AddressLink } from "@/shared/ui/address-link";
import { Button } from "@/shared/ui/button";
import type { Customer } from "../model/schema";
import { customerDiscountLabel, hasCustomerDiscount } from "../model/schema";

/** El número a 10 dígitos de México sale con su lada (52) para `wa.me`. */
function waNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 ? `52${digits}` : digits;
}

/**
 * Datos del cliente en el detalle de una venta o una cotización (Ajustes 8, "Datos de contacto"
 * del detalle del pedido en Runa Forge): nombre, teléfono, correo, dirección con su mapa y el
 * botón para escribirle por WhatsApp con un saludo que ya nombra el folio.
 *
 * `customer` es el vínculo vivo de la ubicación; si quien mira no lo puede leer, va `null` y la
 * tarjeta se arma con lo que el documento congeló (`fallback`).
 */
export function CustomerContactCard({
  customer,
  fallback,
  greeting,
}: {
  customer: Customer | null;
  fallback: { name: string | null; phone: string | null };
  /** "Hola María, te escribo por tu nota V-0012." */
  greeting: (name: string) => string;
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
            <Button asChild size="sm" className="w-fit">
              <a
                href={buildWhatsAppLink(waNumber(phone), greeting(name.split(" ")[0] ?? name))}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle />
                Contactar por WhatsApp
              </a>
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">Sin teléfono para escribirle.</p>
          )}
        </>
      )}
    </section>
  );
}
