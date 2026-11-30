"use client";

import { FileDown, Loader2, MessageCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Quotation } from "@/entities/quotation";
import { useCurrentWorkspaceId } from "@/entities/session";
import { logger } from "@/shared/lib/logger";
import { Button } from "@/shared/ui/button";
import { quotationWhatsAppHref } from "../model/note";

/** PDF de la cotización (react-pdf se carga al pedirlo) y enlace `wa.me` (D-8.5). */
export function QuotationDocActions({
  quotation,
  business,
}: {
  quotation: Quotation;
  business: string;
}) {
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
            const { downloadQuotationPdf } = await import("../lib/quotation-pdf");
            await downloadQuotationPdf(quotation, workspaceId);
          } catch (error) {
            logger.actionError("QuotationDocActions.download", error);
            toast.error("No se pudo generar el PDF");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? <Loader2 className="animate-spin" /> : <FileDown />}
        PDF
      </Button>
      {quotation.status !== "draft" && (
        <Button asChild variant="outline">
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
