"use client";

import { Copy, HandCoins, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { paymentShareText, type PaymentDetails } from "@/entities/payment-details";
import { logShare } from "@/entities/shared-doc";
import { useCurrentWorkspaceId } from "@/entities/session";
import { useMessageTemplate } from "@/features/whatsapp-share";
import { whatsAppHref } from "@/shared/lib/whatsapp";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";

/**
 * "Compartir datos de pago" desde el ticket (D-17.6): folio, saldo, los datos y el enlace al
 * seguimiento, por WhatsApp al cliente o copiado, con el texto de la ubicación (Fase 20). No
 * manda correo.
 */
export function SharePaymentDetailsButton({
  storeTitle,
  ticketId,
  ticketCode,
  balanceCents,
  details,
  trackingUrl,
  customerPhone,
  customerName,
  locationId,
}: {
  storeTitle: string;
  ticketId: string;
  ticketCode: string;
  balanceCents: number;
  details: PaymentDetails;
  trackingUrl: string | null;
  customerPhone: string;
  customerName: string;
  locationId: string;
}) {
  const workspaceId = useCurrentWorkspaceId();
  const template = useMessageTemplate(workspaceId, locationId, "paymentDetails");
  const text = paymentShareText({
    storeTitle,
    ticketCode,
    balanceCents,
    details,
    trackingUrl,
    customerName,
    template,
  });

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
        <DropdownMenuItem asChild>
          <a
            href={whatsAppHref(customerPhone, text)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              void logShare({
                workspaceId,
                kind: "ticket",
                docId: ticketId,
                messageKind: "paymentDetails",
              })
            }
          >
            <MessageCircle />
            Mandar por WhatsApp
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void copy()}>
          <Copy />
          Copiar mensaje
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
