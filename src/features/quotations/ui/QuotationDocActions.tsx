"use client";

import { FileText } from "lucide-react";
import type { Quotation } from "@/entities/quotation";
import { useCurrentWorkspaceId } from "@/entities/session";
import { Button } from "@/shared/ui/button";
import { PdfPreviewDialog } from "@/shared/ui/pdf-preview-dialog";
import { useMessageTemplate, useShareLink, WhatsAppShareButton } from "@/features/whatsapp-share";
import { quotationText } from "../model/note";

/**
 * Vista previa del PDF de la cotización (Ajustes 8, como Runa Forge: se ve, se comparte o se
 * descarga) y el mensaje por WhatsApp con el texto de la ubicación y el enlace a la cotización
 * (Fase 20). Un borrador no se manda. react-pdf se carga sólo al abrir la vista previa.
 */
export function QuotationDocActions({
  quotation,
  business,
  compact = false,
  canShare = true,
}: {
  quotation: Quotation;
  business: string;
  /** En una fila de tabla: botones chicos y sin borde; el enlace se pide al tocar. */
  compact?: boolean;
  /** Quien mira cotiza en la ubicación: pide el enlace y usa sus textos. */
  canShare?: boolean;
}) {
  const size = compact ? "sm" : "default";
  const variant = compact ? "ghost" : "outline";
  const workspaceId = useCurrentWorkspaceId();
  const issued = quotation.status !== "draft";
  const template = useMessageTemplate(
    canShare ? workspaceId : null,
    quotation.locationId,
    "quotation",
  );
  const link = useShareLink({
    workspaceId,
    kind: "quotation",
    docId: quotation.id,
    shareToken: quotation.shareToken,
    enabled: canShare && issued,
    eager: !compact,
  });
  const text = (url: string | null) => quotationText(quotation, business, { template, link: url });
  return (
    <>
      <PdfPreviewDialog
        title={`Cotización ${quotation.folio}`}
        fileName={`cotizacion-${quotation.folio}.pdf`}
        linkHint={issued}
        description={
          quotation.status === "draft"
            ? "Es un borrador: el PDF lo dice y no tiene validez hasta emitirlo."
            : undefined
        }
        build={async () => {
          const { quotationPdfBlob } = await import("../lib/quotation-pdf");
          return quotationPdfBlob(quotation, workspaceId);
        }}
        trigger={
          <Button variant={variant} size={size}>
            <FileText />
            {compact ? "PDF" : "Vista previa / PDF"}
          </Button>
        }
      />
      {issued && (
        <WhatsAppShareButton
          phone={quotation.customerPhone}
          text={link.url || !canShare ? text(link.url) : async () => text(await link.resolveUrl())}
          log={
            canShare
              ? { workspaceId, kind: "quotation", docId: quotation.id, messageKind: "quotation" }
              : null
          }
          variant={variant}
          size={size}
        />
      )}
    </>
  );
}
