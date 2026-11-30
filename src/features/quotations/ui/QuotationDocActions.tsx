"use client";

import { FileText, MessageCircle } from "lucide-react";
import type { Quotation } from "@/entities/quotation";
import { useCurrentWorkspaceId } from "@/entities/session";
import { Button } from "@/shared/ui/button";
import { PdfPreviewDialog } from "@/shared/ui/pdf-preview-dialog";
import { quotationWhatsAppHref } from "../model/note";

/**
 * Vista previa del PDF de la cotización (Ajustes 8, como Runa Forge: se ve, se comparte o se
 * descarga) y enlace `wa.me` (D-8.5). react-pdf se carga sólo al abrir la vista previa.
 */
export function QuotationDocActions({
  quotation,
  business,
  compact = false,
}: {
  quotation: Quotation;
  business: string;
  /** En una fila de tabla: botones chicos y sin borde. */
  compact?: boolean;
}) {
  const size = compact ? "sm" : "default";
  const variant = compact ? "ghost" : "outline";
  const workspaceId = useCurrentWorkspaceId();
  return (
    <>
      <PdfPreviewDialog
        title={`Cotización ${quotation.folio}`}
        fileName={`cotizacion-${quotation.folio}.pdf`}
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
      {quotation.status !== "draft" && (
        <Button asChild variant={variant} size={size}>
          <a
            href={quotationWhatsAppHref(quotation, business)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle />
            WhatsApp
          </a>
        </Button>
      )}
    </>
  );
}
