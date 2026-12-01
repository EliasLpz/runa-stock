"use client";

import { Copy, HandCoins, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { paymentShareText, type PaymentDetails } from "@/entities/payment-details";
import { whatsAppNumber } from "@/entities/sale";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";

/**
 * "Compartir datos de pago" desde el ticket (D-17.6): folio, saldo, los datos y el enlace al
 * seguimiento, por WhatsApp al cliente o copiado. No manda correo.
 */
export function SharePaymentDetailsButton({
  storeTitle,
  ticketCode,
  balanceCents,
  details,
  trackingUrl,
  customerPhone,
}: {
  storeTitle: string;
  ticketCode: string;
  balanceCents: number;
  details: PaymentDetails;
  trackingUrl: string | null;
  customerPhone: string;
}) {
  const text = paymentShareText({ storeTitle, ticketCode, balanceCents, details, trackingUrl });
  const number = whatsAppNumber(customerPhone);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Datos de pago copiados");
    } catch {
      toast.error("No se pudieron copiar los datos");
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline">
          <HandCoins />
          Compartir datos de pago
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {number && (
          <DropdownMenuItem asChild>
            <a
              href={`https://wa.me/${number}?text=${encodeURIComponent(text)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle />
              Mandar por WhatsApp
            </a>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => void copy()}>
          <Copy />
          Copiar mensaje
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
