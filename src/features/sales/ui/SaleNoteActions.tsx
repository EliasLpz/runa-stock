"use client";

import { FileDown, Loader2, MessageCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Sale } from "@/entities/sale";
import { useCurrentWorkspaceId } from "@/entities/session";
import { logger } from "@/shared/lib/logger";
import { Button } from "@/shared/ui/button";
import { saleWhatsAppHref } from "../model/note";

/** Nota de venta en PDF (react-pdf se carga al pedirla) y enlace para mandarla por WhatsApp. */
export function SaleNoteActions({ sale, business }: { sale: Sale; business: string }) {
  const workspaceId = useCurrentWorkspaceId();
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const { downloadSaleNote } = await import("../lib/sale-note-pdf");
            await downloadSaleNote(sale, workspaceId);
          } catch (error) {
            logger.actionError("SaleNoteActions.download", error);
            toast.error("No se pudo generar la nota");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? <Loader2 className="animate-spin" /> : <FileDown />}
        Nota PDF
      </Button>
      <Button asChild variant="outline">
        <a href={saleWhatsAppHref(sale, business)} target="_blank" rel="noopener noreferrer">
          <MessageCircle />
          WhatsApp
        </a>
      </Button>
    </>
  );
}
