"use client";

import { FileText } from "lucide-react";
import type { Sale } from "@/entities/sale";
import { useCurrentWorkspaceId } from "@/entities/session";
import { Button } from "@/shared/ui/button";
import { PdfPreviewDialog } from "@/shared/ui/pdf-preview-dialog";
import { useMessageTemplate, useShareLink, WhatsAppShareButton } from "@/features/whatsapp-share";
import { saleNoteText } from "../model/note";

/**
 * Nota de venta: vista previa del PDF (de ahí se comparte o se descarga, Ajustes 8) y el mensaje
 * por WhatsApp con el texto de la ubicación y el enlace a la nota (Fase 20), que ya trae el PDF.
 * react-pdf se carga sólo al abrir la vista previa.
 */
export function SaleNoteActions({
  sale,
  business,
  compact = false,
  canShare = true,
}: {
  sale: Sale;
  business: string;
  /** En una fila de tabla: botones chicos y sin borde; el enlace se pide al tocar. */
  compact?: boolean;
  /** Quien mira vende en la ubicación de la venta: pide el enlace y usa sus textos. */
  canShare?: boolean;
}) {
  const size = compact ? "sm" : "default";
  const variant = compact ? "ghost" : "outline";
  const workspaceId = useCurrentWorkspaceId();
  const template = useMessageTemplate(canShare ? workspaceId : null, sale.locationId, "sale");
  const link = useShareLink({
    workspaceId,
    kind: "sale",
    docId: sale.id,
    shareToken: sale.shareToken,
    enabled: canShare,
    eager: !compact,
  });
  const text = (url: string | null) => saleNoteText(sale, business, { template, link: url });
  return (
    <>
      <PdfPreviewDialog
        title={`Nota ${sale.folio}`}
        fileName={`nota-${sale.folio}.pdf`}
        linkHint
        build={async () => {
          const { saleNoteBlob } = await import("../lib/sale-note-pdf");
          return saleNoteBlob(sale, workspaceId);
        }}
        trigger={
          <Button variant={variant} size={size}>
            <FileText />
            {compact ? "PDF" : "Nota PDF"}
          </Button>
        }
      />
      <WhatsAppShareButton
        phone={sale.customerPhone}
        text={link.url || !canShare ? text(link.url) : async () => text(await link.resolveUrl())}
        log={canShare ? { workspaceId, kind: "sale", docId: sale.id, messageKind: "sale" } : null}
        variant={variant}
        size={size}
      />
    </>
  );
}
