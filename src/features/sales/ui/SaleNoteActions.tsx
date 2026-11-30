"use client";

import { FileText, MessageCircle } from "lucide-react";
import type { Sale } from "@/entities/sale";
import { useCurrentWorkspaceId } from "@/entities/session";
import { Button } from "@/shared/ui/button";
import { PdfPreviewDialog } from "@/shared/ui/pdf-preview-dialog";
import { saleWhatsAppHref } from "../model/note";

/**
 * Nota de venta: vista previa del PDF (de ahí se comparte o se descarga, Ajustes 8) y el texto
 * por WhatsApp. react-pdf se carga sólo al abrir la vista previa.
 */
export function SaleNoteActions({
  sale,
  business,
  compact = false,
}: {
  sale: Sale;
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
        title={`Nota ${sale.folio}`}
        fileName={`nota-${sale.folio}.pdf`}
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
      <Button asChild variant={variant} size={size}>
        <a href={saleWhatsAppHref(sale, business)} target="_blank" rel="noopener noreferrer">
          <MessageCircle />
          WhatsApp
        </a>
      </Button>
    </>
  );
}
