"use client";

import { Copy, FileText, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { whatsAppNumber } from "@/entities/sale/model/schema";
import { useCurrentUrl } from "@/shared/hooks/useOrigin";
import { Button } from "@/shared/ui/button";
import { PdfPreviewDialog } from "@/shared/ui/pdf-preview-dialog";
import type { OrderPdfInput } from "../lib/order-pdf";

/**
 * Lo que el cliente hace con su pedido para no perderlo (Ajustes 9): el PDF con lo que pidió y el
 * enlace de seguimiento, mandarse el enlace por WhatsApp (a sí mismo o a quien quiera) y copiarlo.
 * El mensaje a la tienda también lleva el enlace, así el chat de los dos lo conserva.
 */
export function OrderShareActions({ order }: { order: Omit<OrderPdfInput, "trackingUrl"> }) {
  const url = useCurrentUrl();
  const storeNumber = whatsAppNumber(order.whatsapp);
  const selfText = `Mi pedido ${order.code} de ${order.storeTitle}: ${url ?? ""}`;
  const storeText = `Hola, sobre mi pedido ${order.code}: ${url ?? ""}`;

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Enlace copiado");
    } catch {
      toast.error("No se pudo copiar; mantén presionada la dirección de arriba.");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {storeNumber && (
        <Button asChild>
          <a
            href={`https://wa.me/${storeNumber}?text=${encodeURIComponent(storeText)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle />
            Escribir a la tienda por WhatsApp
          </a>
        </Button>
      )}
      <div className="grid gap-2 sm:grid-cols-3">
        {url ? (
          <PdfPreviewDialog
            title={`Pedido ${order.code}`}
            fileName={`pedido-${order.code}.pdf`}
            description="Lo que pediste y el enlace para seguirlo. Guárdalo o compártelo."
            build={async () => {
              const { orderPdfBlob } = await import("../lib/order-pdf");
              return orderPdfBlob({ ...order, trackingUrl: url });
            }}
            trigger={
              <Button variant="outline">
                <FileText />
                PDF del pedido
              </Button>
            }
          />
        ) : (
          // Sin dirección todavía (se pinta en el servidor): el diálogo elige cajón o modal según
          // la pantalla, y eso sólo se sabe en el navegador.
          <Button variant="outline" disabled>
            <FileText />
            PDF del pedido
          </Button>
        )}
        <Button asChild variant="outline">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(selfText)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Send />
            Mandar el enlace
          </a>
        </Button>
        <Button variant="outline" onClick={() => void copy()} disabled={!url}>
          <Copy />
          Copiar enlace
        </Button>
      </div>
    </div>
  );
}
