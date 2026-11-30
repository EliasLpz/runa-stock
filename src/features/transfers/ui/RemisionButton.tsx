"use client";

import { FileText } from "lucide-react";
import type { Transfer } from "@/entities/transfer";
import { useCurrentWorkspaceId } from "@/entities/session";
import { Button } from "@/shared/ui/button";
import { PdfPreviewDialog } from "@/shared/ui/pdf-preview-dialog";

/** Remisión en PDF con vista previa (Ajustes 8); react-pdf se carga sólo al abrirla. */
export function RemisionButton({ transfer, from }: { transfer: Transfer; from: string }) {
  const workspaceId = useCurrentWorkspaceId();
  return (
    <PdfPreviewDialog
      title={`Remisión ${transfer.folio}`}
      fileName={`${transfer.folio}.pdf`}
      build={async () => {
        const { remisionBlob } = await import("../lib/remision-pdf");
        return remisionBlob(transfer, from, workspaceId);
      }}
      trigger={
        <Button variant="outline">
          <FileText />
          Remisión PDF
        </Button>
      }
    />
  );
}
